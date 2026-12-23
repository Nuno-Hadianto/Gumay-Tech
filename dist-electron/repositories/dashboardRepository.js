"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardStats = getDashboardStats;
exports.getAlerts = getAlerts;
const db_1 = __importDefault(require("../database/db"));
const drizzleSchema_1 = require("../database/drizzleSchema");
const drizzle_orm_1 = require("drizzle-orm");
const types_1 = require("../shared/types");
function getDashboardStats() {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const currentMonth = today.substring(0, 7); // YYYY-MM
    // Servis Hari Ini
    const todayServicesQuery = db_1.default.drizzle.select({ count: (0, drizzle_orm_1.sql) `COUNT(*)` })
        .from(drizzleSchema_1.serviceOrders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)((0, drizzle_orm_1.sql) `DATE(${drizzleSchema_1.serviceOrders.created_at}, 'localtime')`, today), (0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at)))
        .get();
    const todayServices = todayServicesQuery?.count || 0;
    // Sedang Dikerjakan
    const inProgressQuery = db_1.default.drizzle.select({ count: (0, drizzle_orm_1.sql) `COUNT(*)` })
        .from(drizzleSchema_1.serviceOrders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at), (0, drizzle_orm_1.notInArray)(drizzleSchema_1.serviceOrders.service_status, [
        types_1.ServiceStatus.SELESAI_BELUM_DIAMBIL,
        types_1.ServiceStatus.SELESAI_SUDAH_DIAMBIL,
        types_1.ServiceStatus.BATAL,
        types_1.ServiceStatus.DIBATALKAN
    ])))
        .get();
    const inProgress = inProgressQuery?.count || 0;
    // Selesai (hari ini atau bulan ini atau total?) Let's say all time total completed, or just completed
    const completedQuery = db_1.default.drizzle.select({ count: (0, drizzle_orm_1.sql) `COUNT(*)` })
        .from(drizzleSchema_1.serviceOrders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(drizzleSchema_1.serviceOrders.service_status, [types_1.ServiceStatus.SELESAI_BELUM_DIAMBIL, types_1.ServiceStatus.SELESAI_SUDAH_DIAMBIL]), (0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at)))
        .get();
    const completed = completedQuery?.count || 0;
    // Pendapatan Bulan Ini (Total dari payments)
    const incomeMonthQuery = db_1.default.drizzle.select({ total: (0, drizzle_orm_1.sql) `SUM(${drizzleSchema_1.payments.amount})` })
        .from(drizzleSchema_1.payments)
        .innerJoin(drizzleSchema_1.serviceOrders, (0, drizzle_orm_1.eq)(drizzleSchema_1.payments.service_order_id, drizzleSchema_1.serviceOrders.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)((0, drizzle_orm_1.sql) `strftime('%Y-%m', ${drizzleSchema_1.payments.payment_date}, 'localtime')`, currentMonth), (0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at)))
        .get();
    const incomeMonth = incomeMonthQuery?.total || 0;
    // Omset & HPP (Modal Sparepart) untuk transaksi yang diselesaikan bulan ini
    // Disamakan dengan halaman Laporan agar angka Laba Bersih selalu konsisten
    const completedMonthQuery = db_1.default.drizzle.select({ omset: (0, drizzle_orm_1.sql) `SUM(${drizzleSchema_1.serviceOrders.total_cost})` })
        .from(drizzleSchema_1.serviceOrders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(drizzleSchema_1.serviceOrders.service_status, [types_1.ServiceStatus.SELESAI_BELUM_DIAMBIL, types_1.ServiceStatus.SELESAI_SUDAH_DIAMBIL]), (0, drizzle_orm_1.eq)((0, drizzle_orm_1.sql) `strftime('%Y-%m', ${drizzleSchema_1.serviceOrders.completed_date}, 'localtime')`, currentMonth), (0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at)))
        .get();
    const omsetCompletedMonth = Number(completedMonthQuery?.omset || 0);
    const hppMonthQuery = db_1.default.drizzle.select({ hpp: (0, drizzle_orm_1.sql) `SUM(${drizzleSchema_1.serviceItems.cost_price})` })
        .from(drizzleSchema_1.serviceItems)
        .innerJoin(drizzleSchema_1.serviceOrders, (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceItems.service_order_id, drizzleSchema_1.serviceOrders.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(drizzleSchema_1.serviceOrders.service_status, [types_1.ServiceStatus.SELESAI_BELUM_DIAMBIL, types_1.ServiceStatus.SELESAI_SUDAH_DIAMBIL]), (0, drizzle_orm_1.eq)((0, drizzle_orm_1.sql) `strftime('%Y-%m', ${drizzleSchema_1.serviceOrders.completed_date}, 'localtime')`, currentMonth), (0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at)))
        .get();
    const hppMonth = Number(hppMonthQuery?.hpp || 0);
    const labaBersih = omsetCompletedMonth - hppMonth;
    // Chart Data (Income last 6 months) - using raw sql for complex group by
    const chartDataRaw = db_1.default.prepare(`
        SELECT strftime('%Y-%m', payment_date, 'localtime') as month, SUM(amount) as total 
        FROM payments 
        JOIN service_orders ON payments.service_order_id = service_orders.id
        WHERE date(payment_date, 'localtime') >= date('now', 'localtime', 'start of month', '-5 months')
        AND service_orders.deleted_at IS NULL
        GROUP BY month 
        ORDER BY month ASC
    `).all();
    const chartLabels = [];
    const chartValues = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setDate(1); // Prevent date overflow bug
        d.setMonth(d.getMonth() - i);
        const yyyymm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthName = d.toLocaleString('id-ID', { month: 'short' });
        const row = chartDataRaw.find((r) => r.month === yyyymm);
        chartLabels.push(monthName);
        chartValues.push(row ? row.total : 0);
    }
    // Barang Terlantar / Follow Up
    // 1. Menunggu Sparepart > 7 hari
    const waitingQuery = db_1.default.drizzle.select({
        id: drizzleSchema_1.serviceOrders.id,
        ticket_number: drizzleSchema_1.serviceOrders.ticket_number,
        customer_name: drizzleSchema_1.customers.name,
        customer_phone: drizzleSchema_1.customers.phone,
        service_status: drizzleSchema_1.serviceOrders.service_status,
        days_pending: (0, drizzle_orm_1.sql) `CAST(julianday('now', 'localtime') - julianday(${drizzleSchema_1.serviceOrders.created_at}, 'localtime') AS INTEGER)`
    }).from(drizzleSchema_1.serviceOrders)
        .innerJoin(drizzleSchema_1.customers, (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.customer_id, drizzleSchema_1.customers.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at), (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.service_status, 'Menunggu Sparepart'), (0, drizzle_orm_1.sql) `(julianday('now', 'localtime') - julianday(${drizzleSchema_1.serviceOrders.created_at}, 'localtime')) > 7`)).all();
    // 2. Selesai (Belum Diambil) > 14 hari
    const completedNotPickedQuery = db_1.default.drizzle.select({
        id: drizzleSchema_1.serviceOrders.id,
        ticket_number: drizzleSchema_1.serviceOrders.ticket_number,
        customer_name: drizzleSchema_1.customers.name,
        customer_phone: drizzleSchema_1.customers.phone,
        service_status: drizzleSchema_1.serviceOrders.service_status,
        days_pending: (0, drizzle_orm_1.sql) `CAST(julianday('now', 'localtime') - julianday(${drizzleSchema_1.serviceOrders.completed_date}, 'localtime') AS INTEGER)`
    }).from(drizzleSchema_1.serviceOrders)
        .innerJoin(drizzleSchema_1.customers, (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.customer_id, drizzleSchema_1.customers.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at), (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.service_status, types_1.ServiceStatus.SELESAI_BELUM_DIAMBIL), (0, drizzle_orm_1.isNotNull)(drizzleSchema_1.serviceOrders.completed_date), (0, drizzle_orm_1.sql) `(julianday('now', 'localtime') - julianday(${drizzleSchema_1.serviceOrders.completed_date}, 'localtime')) > 14`)).all();
    const abandonedServices = [
        ...waitingQuery,
        ...completedNotPickedQuery
    ];
    // Service Status Distribution (Donut Chart)
    const statusData = db_1.default.prepare(`
        SELECT service_status, COUNT(*) as count 
        FROM service_orders 
        WHERE deleted_at IS NULL
        GROUP BY service_status
    `).all();
    const serviceStatusChart = {
        labels: statusData.map((s) => s.service_status),
        values: statusData.map((s) => s.count)
    };
    // Top 5 Spare Parts (Bar Chart) - only completed service orders (consistent with reports)
    const topPartsData = db_1.default.prepare(`
        SELECT sp.name, SUM(total_qty) as qty FROM (
            SELECT spare_part_id, quantity as total_qty FROM service_items 
            JOIN service_orders ON service_items.service_order_id = service_orders.id
            WHERE item_type = 'Sparepart'
            AND service_orders.deleted_at IS NULL
            AND service_orders.service_status IN (?, ?)
        ) items
        JOIN spare_parts sp ON sp.id = items.spare_part_id
        GROUP BY sp.id
        ORDER BY qty DESC
        LIMIT 5
    `).all(types_1.ServiceStatus.SELESAI_BELUM_DIAMBIL, types_1.ServiceStatus.SELESAI_SUDAH_DIAMBIL);
    const topPartsChart = {
        labels: topPartsData.map((p) => p.name),
        values: topPartsData.map((p) => p.qty)
    };
    // Todo Items untuk Teknisi
    // 1. Deadline Hari Ini atau Terlewat (Overdue)
    const deadlineQuery = db_1.default.drizzle.select({
        id: drizzleSchema_1.serviceOrders.id,
        ticket_number: drizzleSchema_1.serviceOrders.ticket_number,
        type: (0, drizzle_orm_1.sql) `CASE WHEN date(${drizzleSchema_1.serviceOrders.estimated_completion_date}, 'localtime') < ${today} THEN 'overdue' ELSE 'deadline_today' END`,
        description: (0, drizzle_orm_1.sql) `'Deadline ' || date(${drizzleSchema_1.serviceOrders.estimated_completion_date}, 'localtime')`
    }).from(drizzleSchema_1.serviceOrders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at), (0, drizzle_orm_1.isNotNull)(drizzleSchema_1.serviceOrders.estimated_completion_date), (0, drizzle_orm_1.lte)((0, drizzle_orm_1.sql) `date(${drizzleSchema_1.serviceOrders.estimated_completion_date}, 'localtime')`, today), (0, drizzle_orm_1.notInArray)(drizzleSchema_1.serviceOrders.service_status, [
        types_1.ServiceStatus.SELESAI_BELUM_DIAMBIL,
        types_1.ServiceStatus.SELESAI_SUDAH_DIAMBIL,
        types_1.ServiceStatus.BATAL,
        types_1.ServiceStatus.DIBATALKAN
    ]))).all();
    // 2. Menunggu Sparepart
    const waitingPartQuery = db_1.default.drizzle.select({
        id: drizzleSchema_1.serviceOrders.id,
        ticket_number: drizzleSchema_1.serviceOrders.ticket_number,
        type: (0, drizzle_orm_1.sql) `'waiting_part'`,
        description: (0, drizzle_orm_1.sql) `'Menunggu sparepart'`
    }).from(drizzleSchema_1.serviceOrders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at), (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.service_status, 'Menunggu Sparepart'))).all();
    const todoItems = [
        ...deadlineQuery,
        ...waitingPartQuery
    ];
    return {
        todayServices,
        inProgress,
        completed,
        incomeMonth,
        labaBersih,
        chartData: { labels: chartLabels, values: chartValues },
        serviceStatusChart,
        topPartsChart,
        abandonedServices,
        todoItems
    };
}
function getAlerts() {
    // 1. Menunggu Sparepart > 7 hari
    const waitingQuery = db_1.default.drizzle.select({
        id: drizzleSchema_1.serviceOrders.id,
        ticket_number: drizzleSchema_1.serviceOrders.ticket_number,
        customer_name: drizzleSchema_1.customers.name,
        service_status: drizzleSchema_1.serviceOrders.service_status,
        days_pending: (0, drizzle_orm_1.sql) `CAST(julianday('now', 'localtime') - julianday(${drizzleSchema_1.serviceOrders.created_at}, 'localtime') AS INTEGER)`
    }).from(drizzleSchema_1.serviceOrders)
        .innerJoin(drizzleSchema_1.customers, (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.customer_id, drizzleSchema_1.customers.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at), (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.service_status, 'Menunggu Sparepart'), (0, drizzle_orm_1.sql) `(julianday('now', 'localtime') - julianday(${drizzleSchema_1.serviceOrders.created_at}, 'localtime')) > 7`)).all();
    // 2. Selesai (Belum Diambil) > 14 hari
    const completedNotPickedQuery = db_1.default.drizzle.select({
        id: drizzleSchema_1.serviceOrders.id,
        ticket_number: drizzleSchema_1.serviceOrders.ticket_number,
        customer_name: drizzleSchema_1.customers.name,
        service_status: drizzleSchema_1.serviceOrders.service_status,
        days_pending: (0, drizzle_orm_1.sql) `CAST(julianday('now', 'localtime') - julianday(${drizzleSchema_1.serviceOrders.completed_date}, 'localtime') AS INTEGER)`
    }).from(drizzleSchema_1.serviceOrders)
        .innerJoin(drizzleSchema_1.customers, (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.customer_id, drizzleSchema_1.customers.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.isNull)(drizzleSchema_1.serviceOrders.deleted_at), (0, drizzle_orm_1.eq)(drizzleSchema_1.serviceOrders.service_status, types_1.ServiceStatus.SELESAI_BELUM_DIAMBIL), (0, drizzle_orm_1.isNotNull)(drizzleSchema_1.serviceOrders.completed_date), (0, drizzle_orm_1.sql) `(julianday('now', 'localtime') - julianday(${drizzleSchema_1.serviceOrders.completed_date}, 'localtime')) > 14`)).all();
    return [
        ...waitingQuery,
        ...completedNotPickedQuery
    ];
}
