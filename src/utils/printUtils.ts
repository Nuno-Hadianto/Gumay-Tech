import type { Settings, ServiceOrder, ServiceItem, Payment } from '../../shared/types'

const escapeHtml = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const formatDateSafe = (dateStr?: string | null): string => {
  if (!dateStr) return '-'
  try {
    const normalized = dateStr.endsWith('Z') ? dateStr : `${dateStr.replace(' ', 'T')}Z`
    const d = new Date(normalized)
    return isNaN(d.getTime())
      ? new Date(dateStr).toLocaleDateString('id-ID')
      : d.toLocaleDateString('id-ID')
  } catch {
    return dateStr
  }
}

const getSignatureHtml = (signatureBase64?: string | null): string => {
  if (signatureBase64 && signatureBase64.startsWith('data:image/')) {
    return `<img src="${escapeHtml(signatureBase64)}" style="height: 60px; object-fit: contain; margin: 10px 0;" alt="Tanda Tangan" />`
  }
  return '<div style="height: 60px; margin: 10px 0;"></div>'
}

const getLogoImgHtml = (logoBase64: string | null, className: string): string => {
  if (logoBase64 && logoBase64.startsWith('data:image/')) {
    return `<img src="${escapeHtml(logoBase64)}" alt="Logo" class="${className}" />`
  }
  return ''
}

export const generateNotaHtml = (
  settings: Partial<Settings> | null,
  service: Partial<ServiceOrder> | null,
  logoBase64: string | null,
  signatureBase64?: string | null
) => {
  settings = settings || {}
  const sigHtml = getSignatureHtml(signatureBase64)
  const logoImgHtml = getLogoImgHtml(logoBase64, 'nota-logo')
  const businessName = escapeHtml(settings.business_name || 'GUMAY TECH')
  const customerName = service ? escapeHtml(service.customer_name) : '............................'
  return `
        <div class="print-nota nota-wrapper">
            <!-- Header -->
            <div class="nota-header">
                <div class="nota-header-left">
                    ${logoImgHtml}
                    <div class="nota-biz-info">
                        <h2 class="nota-biz-name">${businessName}</h2>
                        <div class="nota-biz-addr">📍 ${escapeHtml(settings.address || '')}</div>
                        <div class="nota-biz-phone">📞 ${escapeHtml(settings.whatsapp || settings.phone || '')}</div>
                    </div>
                </div>
                <div class="nota-header-right">
                    <h1 class="nota-title">TANDA TERIMA</h1>
                    <div class="nota-no"><strong>No:</strong> ${service ? escapeHtml(service.ticket_number) : '...................................'}</div>
                    <div class="nota-date">Tanggal: ${service ? escapeHtml(formatDateSafe(service.created_at)) : '...................................'}</div>
                </div>
            </div>
            
            <!-- Body: 3 Columns -->
            <div class="nota-body">
                <!-- Pelanggan -->
                <div class="nota-col">
                    <h4 class="nota-col-title">Data Pelanggan</h4>
                    <table class="nota-table">
                        <tr><td class="nota-label">Nama</td><td>: <strong>${customerName}</strong></td></tr>
                        <tr><td class="nota-label">No. HP</td><td>: ${service ? escapeHtml(service.customer_phone || '-') : '............................'}</td></tr>
                        <tr><td class="nota-label">Alamat</td><td>: ${service ? escapeHtml(service.customer_address || '-') : '............................'}</td></tr>
                    </table>
                </div>
                
                <!-- Perangkat -->
                <div class="nota-col">
                    <h4 class="nota-col-title">Data Perangkat</h4>
                    <table class="nota-table">
                        <tr><td class="nota-label">Jenis</td><td>: <strong>${service ? escapeHtml(service.device_type) : '............................'}</strong></td></tr>
                        <tr><td class="nota-label">Merk/Tipe</td><td>: ${service ? `${escapeHtml(service.brand || '')} ${escapeHtml(service.model || '')}` : '............................'}</td></tr>
                        <tr><td class="nota-label">SN</td><td>: ${service ? escapeHtml(service.serial_number || '-') : '............................'}</td></tr>
                    </table>
                </div>
                
                <!-- Keluhan -->
                <div class="nota-col" style="flex: 1.5;">
                    <h4 class="nota-col-title">Keluhan / Kerusakan</h4>
                    <div class="nota-complaint" style="white-space: pre-wrap;">${
                      service
                        ? (() => {
                            let out = ''
                            const txt = service.customer_complaint || ''
                            const sep = '\n\n[Kelengkapan & Kondisi Fisik]:\n'
                            const idx = txt.indexOf(sep)
                            if (idx !== -1) {
                              out += escapeHtml(txt.substring(0, idx))
                              if (!service.accessories && !service.physical_condition) {
                                out +=
                                  '<br/><br/><strong>Kelengkapan & Kondisi Fisik (Legacy):</strong><br/>' +
                                  escapeHtml(txt.substring(idx + sep.length))
                              }
                            } else {
                              out += escapeHtml(txt)
                            }
                            if (service.accessories)
                              out +=
                                '<br/><br/><strong>Kelengkapan:</strong> ' +
                                escapeHtml(service.accessories)
                            if (service.physical_condition)
                              out +=
                                '<br/><br/><strong>Kondisi Fisik:</strong> ' +
                                escapeHtml(service.physical_condition)
                            return (
                              out ||
                              '..................................................<br/>..................................................<br/>..................................................'
                            )
                          })()
                        : '..................................................<br/>..................................................<br/>..................................................'
                    }</div>
                </div>
            </div>
            
            <div class="nota-footer">
                <div class="nota-terms">
                    <h4>Syarat & Ketentuan:</h4>
                    <ol>
                        <li>Nota ini adalah bukti sah penyerahan barang. Harap dibawa saat pengambilan.</li>
                        <li>Barang yang tidak diambil dalam 30 hari sejak selesai servis bukan tanggung jawab kami.</li>
                        <li>Kerusakan data / kehilangan data di luar tanggung jawab kami. Mohon backup data Anda.</li>
                    </ol>
                </div>
                
                <div class="nota-sig-box">
                    <div class="nota-sig-title">Hormat Kami,</div>
                    ${sigHtml}
                    <div class="nota-sig-line">${escapeHtml(settings.business_name || 'Toko')}</div>
                </div>
                
                <div class="nota-sig-box">
                    <div class="nota-sig-title">Pelanggan,</div>
                    <div class="nota-sig-line">${customerName}</div>
                </div>
            </div>
        </div>
    `
}

export const generateInvoiceHtml = (
  settings: Partial<Settings> | null,
  service: Partial<ServiceOrder>,
  items: Partial<ServiceItem>[] | null,
  payments: Partial<Payment>[] | null,
  logoBase64: string | null,
  signatureBase64?: string | null
) => {
  settings = settings || {}
  const sigHtml = getSignatureHtml(signatureBase64)
  const formatRp = (val: number | string | undefined | null) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(Number(val || 0))

  let itemsHtml = ''
  if (items && items.length > 0) {
    items.forEach((i: Partial<ServiceItem> & { part_name?: string }) => {
      let desc = i.description
      if (i.item_type === 'Sparepart') desc = i.part_name || desc
      itemsHtml += `
                <tr class="inv-tr">
                    <td class="inv-td-desc">
                        <div class="inv-item-title">${escapeHtml(desc)}</div>
                        <div class="inv-item-sub">${escapeHtml(i.item_type)} &bull; Qty: ${escapeHtml(i.quantity)} &bull; ${escapeHtml(formatRp(i.price))}/item</div>
                    </td>
                    <td class="inv-td-amount">${escapeHtml(formatRp(i.total))}</td>
                </tr>
            `
    })
  } else {
    itemsHtml = `<tr><td colspan="2" class="inv-empty">Belum ada rincian biaya.</td></tr>`
  }

  let totalPaid = 0
  if (payments && payments.length > 0) {
    totalPaid = payments.reduce((acc: number, p: Partial<Payment>) => acc + (p.amount || 0), 0)
  }
  const remaining = (service.total_cost || 0) - totalPaid

  const logoHtml =
    getLogoImgHtml(logoBase64, 'inv-logo') ||
    `<div class="inv-logo-placeholder">${escapeHtml((settings.business_name || 'G').charAt(0))}</div>`
  const businessName = escapeHtml(settings.business_name || 'GUMAY TECH')

  return `
        <div class="print-invoice invoice-box">
            <!-- Header Section -->
            <div class="inv-header">
                <div class="inv-header-left">
                    ${logoHtml}
                    <div class="inv-biz-info">
                        <h2 class="inv-biz-name">${businessName}</h2>
                        <div class="inv-biz-addr">📍 ${escapeHtml(settings.address || '')}</div>
                        <div class="inv-biz-phone">${escapeHtml(settings.whatsapp || settings.phone || '')}</div>
                    </div>
                </div>
                <div class="inv-header-right">
                    <h1 class="inv-title">INVOICE</h1>
                    <div class="inv-meta-box">
                        <div class="inv-meta-label">No. Tiket</div>
                        <div class="inv-meta-value">${escapeHtml(service.ticket_number)}</div>
                        <div class="inv-meta-label inv-meta-label-mt">Tanggal</div>
                        <div class="inv-meta-value-sm">${escapeHtml(new Date().toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' }))}</div>
                    </div>
                </div>
            </div>
            
            <!-- Customer & Device Info -->
            <div class="inv-info-row">
                <div class="inv-info-card">
                    <div class="inv-info-title">Tagihan Kepada</div>
                    <div class="inv-info-main">${escapeHtml(service.customer_name)}</div>
                    <div class="inv-info-sub">${escapeHtml(service.customer_phone || '-')}</div>
                </div>
                <div class="inv-info-card">
                    <div class="inv-info-title">Informasi Perangkat</div>
                    <div class="inv-info-main">${escapeHtml(service.device_type)} ${escapeHtml(service.brand || '')}</div>
                    <div class="inv-info-sub">${escapeHtml(service.model || '-')}</div>
                </div>
            </div>
            
            <!-- Items Table -->
            <table class="inv-table">
                <thead>
                    <tr>
                        <th class="inv-th-left">Deskripsi Layanan / Suku Cadang</th>
                        <th class="inv-th-right">Subtotal</th>
                    </tr>
                </thead>
                <tbody>
                    ${itemsHtml}
                </tbody>
            </table>
            
            <!-- Summary & Totals -->
            <div class="inv-summary-row">
                <div class="inv-totals-box">
                    <table class="inv-totals-table">
                        <tr>
                            <td class="inv-tot-label">Total Biaya:</td>
                            <td class="inv-tot-val">${escapeHtml(formatRp(service.total_cost || 0))}</td>
                        </tr>
                        <tr>
                            <td class="inv-tot-label">Telah Dibayar:</td>
                            <td class="inv-tot-val-paid">${escapeHtml(formatRp(totalPaid))}</td>
                        </tr>
                        <tr><td colspan="2"><hr class="inv-tot-hr"></td></tr>
                        <tr>
                            <td class="inv-bal-label">Sisa Tagihan:</td>
                            <td class="inv-bal-val ${remaining > 0 ? 'inv-bal-unpaid' : 'inv-bal-paid'}">${escapeHtml(formatRp(Math.max(0, remaining)))}</td>
                        </tr>
                    </table>
                </div>
            </div>
            
            <!-- Signatures -->
            <div class="inv-signatures">
                <div class="inv-sig-col">
                    <div class="nota-sig-title">Pelanggan</div>
                    <div class="nota-sig-line">${escapeHtml(service.customer_name)}</div>
                </div>
                <div class="inv-sig-col">
                    <div class="nota-sig-title">Hormat Kami</div>
                    ${sigHtml}
                    <div class="nota-sig-line">${businessName}</div>
                </div>
            </div>
        </div>
    `
}

export const printHtml = async (html: string, landscape: boolean = false) => {
  const printArea = document.getElementById('print-area')
  if (printArea) {
    let styleTag = document.getElementById('dynamic-print-style')
    try {
      printArea.innerHTML = html

      // Wait for images to load before printing
      const images = printArea.querySelectorAll('img')
      const imagePromises = Array.from(images).map((img) => {
        if (img.complete) return Promise.resolve()
        return new Promise((resolve) => {
          img.onload = resolve
          img.onerror = resolve
        })
      })
      await Promise.all(imagePromises)

      // Give browser a tiny delay to ensure paint is complete
      await new Promise((resolve) => setTimeout(resolve, 50))

      if (!styleTag) {
        styleTag = document.createElement('style')
        styleTag.id = 'dynamic-print-style'
        document.head.appendChild(styleTag)
      }
      styleTag.innerHTML = landscape
        ? '@media print { @page { size: A5 landscape; } }'
        : '@media print { @page { size: A4 portrait; } }'

      if (window.api && window.api.printPreview) {
        const pdfOptions: Record<string, boolean | string> = {
          landscape,
          pageSize: landscape ? 'A5' : 'A4'
        }
        await window.api.printPreview(pdfOptions)
      } else {
        // Fallback for native browser
        window.print()
      }
    } finally {
      printArea.innerHTML = ''
      if (styleTag) styleTag.innerHTML = ''
    }
  }
}

export const exportHtmlToPdf = async (html: string, filename: string) => {
  if (window.api && window.api.exportPdf) {
    return await window.api.exportPdf({ html, filename })
  }
  return { success: false, error: 'API exportPdf not found' }
}

