import db from '../../database/db';
import Database from 'better-sqlite3';
export {};
import type { IpcMainInvokeEvent, PrintToPDFOptions } from 'electron';
import type { Settings, Payment } from '../../shared/types';
import {  app, ipcMain, dialog, shell, BrowserWindow, Notification  } from 'electron';
import fs from 'fs';
import path from 'path';
import os from 'os';

import url from 'url';

import * as dashboardController from '../../controllers/dashboardController';
import * as paymentController from '../../controllers/paymentController';
import * as settingsController from '../../controllers/settingsController';
import * as reportController from '../../controllers/reportController';
import log from 'electron-log';

function registerMiscIpc(getMainWindow: () => BrowserWindow | null) {
  // Dashboard
  ipcMain.handle('get-dashboard-stats', () => dashboardController.getDashboardStats());
  ipcMain.handle('get-alerts', () => dashboardController.getAlerts());

  // Native Notifications
  ipcMain.handle('show-notification', (_event: IpcMainInvokeEvent, { title, body }: { title: string, body: string }) => {
    new Notification({ title, body }).show();
    return true;
  });

  // Payments
  ipcMain.handle('get-payments', (_event: IpcMainInvokeEvent, serviceId: number) => paymentController.getPaymentsByServiceId(serviceId));
  ipcMain.handle('add-payment', (_event: IpcMainInvokeEvent, data: Omit<Payment, 'id'>) => paymentController.addPayment(data));
  ipcMain.handle('delete-payment', (_event: IpcMainInvokeEvent, id: number) => paymentController.deletePayment(id));

  // Settings
  ipcMain.handle('get-settings', () => settingsController.getSettings());
  ipcMain.handle('update-settings', (_event: IpcMainInvokeEvent, data: Settings) => settingsController.updateSettings(data));

  // Reports
  ipcMain.handle('get-income-report', (_event: IpcMainInvokeEvent, start: string, end: string) => reportController.getIncomeReport(start, end));
  ipcMain.handle('get-completed-services', (_event: IpcMainInvokeEvent, start: string, end: string) => reportController.getCompletedServices(start, end));
  ipcMain.handle('get-top-spareparts', (_event: IpcMainInvokeEvent, start: string, end: string) => reportController.getTopSpareparts(start, end));
  ipcMain.handle('get-report-breakdown', (_event: IpcMainInvokeEvent, start: string, end: string) => reportController.getReportBreakdown(start, end));

  // Backup & Restore
  ipcMain.handle('get-db-size', async () => {
    try {
      const dbPath = path.join(app.getPath('userData'), 'database', 'gumay_tech.db');
      if (fs.existsSync(dbPath)) {
        const stats = fs.statSync(dbPath);
        return stats.size;
      }
      return 0;
    } catch (error) {
      log.error('Error getting DB size:', error);
      return 0;
    }
  });

  ipcMain.handle('backup-database', async () => {
    // const dbPath = path.join(app.getPath('userData'), 'database', 'gumay_tech.db');
    const defaultPath = `Gumay_Tech_Backup_${new Date().toISOString().split('T')[0]}.db`;
    const { filePath } = await dialog.showSaveDialog({
      title: 'Backup Database',
      defaultPath: defaultPath,
      filters: [{ name: 'Database', extensions: ['db'] }]
    });
    
    if (filePath) {
      await db.backup(filePath);
      return true;
    }
    return false;
  });

  ipcMain.handle('select-directory', async () => {
    const { filePaths } = await dialog.showOpenDialog({
      title: 'Pilih Folder',
      properties: ['openDirectory']
    });
    if (filePaths && filePaths.length > 0) {
      return filePaths[0];
    }
    return null;
  });

  ipcMain.handle('restore-database', async () => {
    const { filePaths } = await dialog.showOpenDialog({
      title: 'Restore Database',
      properties: ['openFile'],
      filters: [{ name: 'Database', extensions: ['db'] }]
    });

    if (!filePaths || filePaths.length === 0) {
      return false;
    }

    const sourcePath = filePaths[0];
    const dbDir = path.join(app.getPath('userData'), 'database');
    const dbPath = path.join(dbDir, 'gumay_tech.db');

    // 1. Validate selected file is a healthy SQLite DB with core tables before touching active DB
    let testDb: Database.Database | null = null;
    try {
      testDb = new Database(sourcePath, { readonly: true, fileMustExist: true });
      const integrity = testDb.pragma('integrity_check', { simple: true });
      if (integrity !== 'ok') {
        throw new Error('File database rusak (gagal pemeriksaan integritas).');
      }
      const tables = testDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all() as Array<{ name: string }>;
      const tableNames = new Set(tables.map((t) => t.name));
      const requiredTables = ['customers', 'devices', 'service_orders', 'settings'];
      const missingTables = requiredTables.filter((t) => !tableNames.has(t));
      if (missingTables.length > 0) {
        throw new Error(
          `File bukan database Gumay Tech yang valid (tabel tidak ditemukan: ${missingTables.join(', ')}).`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      log.error('Restore validation failed:', err);
      throw new Error(`Validasi file restore gagal: ${msg}`);
    } finally {
      if (testDb && testDb.open) {
        testDb.close();
      }
    }

    // 2. Make a safety backup of the current database while it is still open
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safetyBackupPath = path.join(dbDir, `gumay_tech.pre-restore-${timestamp}.db`);
    const tempRestorePath = path.join(dbDir, `gumay_tech.restore-tmp-${Date.now()}.db`);

    try {
      if (fs.existsSync(dbPath)) {
        await db.backup(safetyBackupPath);
        log.info('Safety backup before restore created at:', safetyBackupPath);
      }

      // Copy into same directory first for safer swap
      fs.copyFileSync(sourcePath, tempRestorePath);

      db.close();

      // Remove WAL/SHM sidecar files if present so SQLite does not replay old journal
      for (const suffix of ['-wal', '-shm']) {
        const sidecar = `${dbPath}${suffix}`;
        if (fs.existsSync(sidecar)) {
          fs.unlinkSync(sidecar);
        }
      }

      try {
        fs.renameSync(tempRestorePath, dbPath);
      } catch {
        fs.copyFileSync(tempRestorePath, dbPath);
        fs.unlinkSync(tempRestorePath);
      }

      setTimeout(() => {
        app.relaunch();
        app.exit(0);
      }, 1500);
      return true;
    } catch (err: unknown) {
      log.error('Restore database failed:', err);
      if (fs.existsSync(tempRestorePath)) {
        try {
          fs.unlinkSync(tempRestorePath);
        } catch {
          // ignore cleanup failure
        }
      }
      // Attempt to roll back to safety backup if active DB was closed/replaced
      if (fs.existsSync(safetyBackupPath) && (!fs.existsSync(dbPath) || !db.open)) {
        try {
          fs.copyFileSync(safetyBackupPath, dbPath);
          log.info('Rolled back database from safety backup:', safetyBackupPath);
        } catch (rollbackErr) {
          log.error('Failed to roll back database:', rollbackErr);
        }
        setTimeout(() => {
          app.relaunch();
          app.exit(0);
        }, 1500);
      }
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Gagal memulihkan database: ${msg}`);
    }
  });



  // Export & Print


  ipcMain.handle('export-pdf', async (_event: IpcMainInvokeEvent, { html, filename }: { html: string, filename: string }) => {
    let pdfWindow: BrowserWindow | null = null;
    let tmpHtmlPath: string | null = null;
    try {
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'Simpan PDF',
        defaultPath: filename || 'Invoice.pdf',
        filters: [{ name: 'PDF Files', extensions: ['pdf'] }]
      });

      if (canceled || !filePath) return { success: false, canceled: true };

      pdfWindow = new BrowserWindow({
        show: false,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true
        }
      });
      tmpHtmlPath = path.join(os.tmpdir(), `print_${Date.now()}.html`);
      fs.writeFileSync(tmpHtmlPath, html, 'utf-8');

      await pdfWindow.loadURL(url.pathToFileURL(tmpHtmlPath).href);
      await pdfWindow.webContents.executeJavaScript('document.fonts.ready').catch(() => {});

      const pdfData = await pdfWindow.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
      fs.writeFileSync(filePath, pdfData);

      return { success: true, filePath };
    } catch (error: unknown) {
      log.error('Error generating PDF:', error);
      return { success: false, error: (error as Error).message };
    } finally {
      if (pdfWindow && !pdfWindow.isDestroyed()) {
        pdfWindow.destroy();
      }
      if (tmpHtmlPath && fs.existsSync(tmpHtmlPath)) {
        try {
          fs.unlinkSync(tmpHtmlPath);
        } catch {
          // ignore
        }
      }
    }
  });

  ipcMain.handle('print-preview', async (_event: IpcMainInvokeEvent, options: Record<string, unknown> = {}) => {
    try {
      // Clean up stale print preview PDFs older than 1 hour
      try {
        const tmpDir = os.tmpdir();
        const oneHourAgo = Date.now() - 60 * 60 * 1000;
        for (const file of fs.readdirSync(tmpDir)) {
          if (file.startsWith('gumay_print_') && file.endsWith('.pdf')) {
            const fullPath = path.join(tmpDir, file);
            const stat = fs.statSync(fullPath);
            if (stat.mtimeMs < oneHourAgo) {
              fs.unlinkSync(fullPath);
            }
          }
        }
      } catch {
        // ignore temp cleanup errors
      }

      const pdfPath = path.join(os.tmpdir(), `gumay_print_${Date.now()}.pdf`);
      const pdfOptions: PrintToPDFOptions = {
        printBackground: true,
        landscape: Boolean(options.landscape),
        preferCSSPageSize: true,
        margins: { marginType: 'none' }
      };
      if (typeof options.pageSize === 'string') {
        pdfOptions.pageSize = options.pageSize as PrintToPDFOptions['pageSize'];
      }
      const targetWindow = getMainWindow();
      if (!targetWindow || targetWindow.isDestroyed()) {
        throw new Error('Jendela aplikasi tidak tersedia untuk pratinjau cetak.');
      }
      const pdfData = await targetWindow.webContents.printToPDF(pdfOptions);
      fs.writeFileSync(pdfPath, pdfData);
      await shell.openPath(pdfPath);
      return true;
    } catch (error: unknown) {
      log.error('Error generating print preview:', error);
      throw error;
    }
  });

  ipcMain.handle('open-external-url', async (_event: IpcMainInvokeEvent, targetUrl: string) => {
    try {
      const parsed = new URL(targetUrl);
      const allowedProtocols = new Set(['https:', 'http:', 'mailto:']);
      if (!allowedProtocols.has(parsed.protocol)) {
        log.warn(`Blocked opening external URL with disallowed protocol: ${parsed.protocol}`);
        return false;
      }
      await shell.openExternal(parsed.href);
      return true;
    } catch (error: unknown) {
      log.error('Failed to open external url:', error);
      return false;
    }
  });

  ipcMain.handle('get-logo-base64', async () => {
    try {
      let logoPath = path.join(__dirname, '..', '..', '..', 'public', 'img', 'logo.png');
      if (!fs.existsSync(logoPath) && app) {
        logoPath = path.join(app.getAppPath(), 'public', 'img', 'logo.png');
      }
      if (fs.existsSync(logoPath)) {
        const ext = path.extname(logoPath).toLowerCase();
        const mimeType = ext === '.png' ? 'image/png' : (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png');
        const bitmap = fs.readFileSync(logoPath);
        return `data:${mimeType};base64,${bitmap.toString('base64')}`;
      }
      return null;
    } catch (error: unknown) {
      log.error('Failed to read logo:', error);
      return null;
    }
  });

  ipcMain.handle('get-signature-base64', async () => {
    try {
      let sigPath = path.join(__dirname, '..', '..', '..', 'public', 'img', 'tanda-tangan.png');
      if (!fs.existsSync(sigPath) && app) {
        sigPath = path.join(app.getAppPath(), 'public', 'img', 'tanda-tangan.png');
      }
      if (fs.existsSync(sigPath)) {
        const ext = path.extname(sigPath).toLowerCase();
        const mimeType = ext === '.png' ? 'image/png' : (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png');
        const bitmap = fs.readFileSync(sigPath);
        return `data:${mimeType};base64,${bitmap.toString('base64')}`;
      }
      return null;
    } catch (error: unknown) {
      log.error('Failed to read signature:', error);
      return null;
    }
  });
}

export {  registerMiscIpc  };

