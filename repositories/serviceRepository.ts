import { ServiceOrder, ServiceStatus, PaymentStatus, PaginatedResponse } from '../shared/types';
import db from '../database/db';
import {  serviceOrders, customers, devices, serviceStatusHistory  } from '../database/drizzleSchema';
import {  eq, like, notLike, notInArray, or, asc, desc, sql, and, gte, isNotNull, isNull, SQL  } from 'drizzle-orm';

function generateTicketNumber() {
    const year = new Date().getFullYear();
    const prefix = `NSV-${year}-`;
    
    const lastOrder = db.drizzle.select({ ticket_number: serviceOrders.ticket_number })
        .from(serviceOrders)
        .where(like(serviceOrders.ticket_number, `${prefix}%`))
        .orderBy(desc(serviceOrders.id))
        .limit(1).get();
    
    let nextNum = 1;
    if (lastOrder && lastOrder.ticket_number) {
        const parts = lastOrder.ticket_number.split('-');
        if (parts.length === 3) {
            nextNum = parseInt(parts[2], 10) + 1;
        }
    }
    return `${prefix}${nextNum.toString().padStart(4, '0')}`;
}

function getServices(searchQuery: string = '', page: number = 1, limit: number = 50, technicianFilter?: string, sortBy: string = 'id_desc'): PaginatedResponse<ServiceOrder> {
    const offset = (page - 1) * limit;
    
    const baseQuery = db.drizzle.select({
        id: serviceOrders.id,
        ticket_number: serviceOrders.ticket_number,
        customer_id: serviceOrders.customer_id,
        device_id: serviceOrders.device_id,
        received_date: serviceOrders.received_date,
        estimated_completion_date: serviceOrders.estimated_completion_date,
        customer_complaint: serviceOrders.customer_complaint,
        accessories: serviceOrders.accessories,
        physical_condition: serviceOrders.physical_condition,
        diagnosis_result: serviceOrders.diagnosis_result,
        actions_taken: serviceOrders.actions_taken,
        technician_notes: serviceOrders.technician_notes,
        total_cost: serviceOrders.total_cost,
        service_status: serviceOrders.service_status,
        payment_status: serviceOrders.payment_status,
        completed_date: serviceOrders.completed_date,
        created_at: serviceOrders.created_at,
        updated_at: serviceOrders.updated_at,
        customer_name: customers.name,
        brand: devices.brand,
        model: devices.model,
        device_type: devices.device_type
    }).from(serviceOrders)
      .innerJoin(customers, eq(serviceOrders.customer_id, customers.id))
      .innerJoin(devices, eq(serviceOrders.device_id, devices.id));

    const countQuery = db.drizzle.select({ count: sql`count(*)` })
        .from(serviceOrders)
        .innerJoin(customers, eq(serviceOrders.customer_id, customers.id))
        .innerJoin(devices, eq(serviceOrders.device_id, devices.id));

    let data, total;
    let condition: SQL | undefined = isNull(serviceOrders.deleted_at);
    
    if (searchQuery) {
        if (searchQuery === 'Sedang Dikerjakan') {
            condition = and(
                isNull(serviceOrders.deleted_at),
                notLike(serviceOrders.service_status, '%Selesai%'),
                notInArray(serviceOrders.service_status, [ServiceStatus.BATAL, ServiceStatus.DIBATALKAN])
            );
        } else if (searchQuery === 'Hari Ini') {
            const d = new Date();
            const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            condition = and(
                isNull(serviceOrders.deleted_at),
                eq(sql`DATE(${serviceOrders.created_at}, 'localtime')`, today)
            );
        } else {
            const qStr = `%${searchQuery}%`;
            condition = and(
                isNull(serviceOrders.deleted_at),
                or(
                    like(serviceOrders.ticket_number, qStr),
                    like(customers.name, qStr),
                    like(devices.brand, qStr),
                    like(serviceOrders.service_status, qStr)
                )
            );
        }
    }
    
    let orderByClause;
    switch (sortBy) {
        case 'name_asc':
            orderByClause = [asc(customers.name), asc(devices.brand)];
            break;
        case 'name_desc':
            orderByClause = [desc(customers.name), desc(devices.brand)];
            break;
        case 'id_desc':
            orderByClause = [desc(serviceOrders.id)];
            break;
        case 'id_asc':
            orderByClause = [asc(serviceOrders.id)];
            break;
        default:
            orderByClause = [desc(serviceOrders.id)];
    }
    
    if (condition) {
        data = baseQuery.where(condition).orderBy(...orderByClause).limit(limit).offset(offset).all();
        const t = countQuery.where(condition).get();
        total = t ? Number((t as { count: number | string }).count) : 0;
    } else {
        data = baseQuery.orderBy(...orderByClause).limit(limit).offset(offset).all();
        const t = countQuery.get();
        total = t ? Number((t as { count: number | string }).count) : 0;
    }
    
    return { data, total, page, limit };
}

function getServiceById(id: number | string) {
    return db.drizzle.select({
        id: serviceOrders.id,
        ticket_number: serviceOrders.ticket_number,
        customer_id: serviceOrders.customer_id,
        device_id: serviceOrders.device_id,
        received_date: serviceOrders.received_date,
        estimated_completion_date: serviceOrders.estimated_completion_date,
        customer_complaint: serviceOrders.customer_complaint,
        accessories: serviceOrders.accessories,
        physical_condition: serviceOrders.physical_condition,
        diagnosis_result: serviceOrders.diagnosis_result,
        actions_taken: serviceOrders.actions_taken,
        technician_notes: serviceOrders.technician_notes,
        total_cost: serviceOrders.total_cost,
        service_status: serviceOrders.service_status,
        payment_status: serviceOrders.payment_status,
        completed_date: serviceOrders.completed_date,
        created_at: serviceOrders.created_at,
        updated_at: serviceOrders.updated_at,
        warranty_end_date: serviceOrders.warranty_end_date,
        customer_name: customers.name,
        customer_phone: customers.phone,
        customer_address: customers.address,
        brand: devices.brand,
        model: devices.model,
        device_type: devices.device_type,
        serial_number: devices.serial_number,
        color: devices.color
    }).from(serviceOrders)
      .innerJoin(customers, eq(serviceOrders.customer_id, customers.id))
      .innerJoin(devices, eq(serviceOrders.device_id, devices.id))
      .where(and(eq(serviceOrders.id, Number(id)), isNull(serviceOrders.deleted_at)))
      .get();
}

function getServiceByTicketNumber(ticketNumber: string) {
    return db.drizzle.select({ id: serviceOrders.id }).from(serviceOrders)
        .where(and(eq(serviceOrders.ticket_number, ticketNumber), isNull(serviceOrders.deleted_at))).get();
}

function getServiceStatusHistory(serviceOrderId: number | string) {
    return db.drizzle.select().from(serviceStatusHistory)
        .where(eq(serviceStatusHistory.service_order_id, Number(serviceOrderId)))
        .orderBy(asc(serviceStatusHistory.id)).all();
}

function addService(data: ServiceOrder) {
    const { customer_id, device_id, estimated_completion_date, customer_complaint, accessories, physical_condition } = data;
    const ticket_number = generateTicketNumber();
    
    return db.transaction(() => {
        let finalComplaint = customer_complaint;
        let finalPaymentStatus: string = PaymentStatus.BELUM_BAYAR;
        
        const warranty = checkWarranty(device_id);
        if (warranty) {
            finalComplaint = `(Klaim Garansi dari ${warranty.ticket_number}) ${customer_complaint || ''}`;
            finalPaymentStatus = PaymentStatus.GRATIS;
        }

        const info = db.drizzle.insert(serviceOrders).values({
            ticket_number, 
            customer_id, 
            device_id, 
            estimated_completion_date, 
            customer_complaint: finalComplaint,
            accessories,
            physical_condition,
            service_status: 'Diterima',
            payment_status: finalPaymentStatus
        }).run();
        
        const serviceOrderId = info.lastInsertRowid;
        
        db.drizzle.insert(serviceStatusHistory).values({
            service_order_id: serviceOrderId,
            status: 'Diterima',
            notes: 'Servis diterima'
        }).run();
        
        return serviceOrderId;
    })();
}

function updateServiceStatus(id: number | string, status: string, notes: string, warrantyDays: number = 0) {
    return db.transaction(() => {
        db.drizzle.update(serviceOrders).set({
            service_status: status,
            updated_at: sql`CURRENT_TIMESTAMP`
        }).where(eq(serviceOrders.id, Number(id))).run();
        
        db.drizzle.insert(serviceStatusHistory).values({
            service_order_id: Number(id),
            status,
            notes
        }).run();
        
        if (status === 'Selesai (Belum Diambil)' || status === 'Selesai (Sudah Diambil)' || status.includes('Selesai')) {
            const so = db.drizzle.select({ completed_date: serviceOrders.completed_date })
                .from(serviceOrders).where(eq(serviceOrders.id, Number(id))).get();
                
            if (so && !so.completed_date) {
                db.drizzle.update(serviceOrders).set({ completed_date: sql`CURRENT_TIMESTAMP` })
                    .where(eq(serviceOrders.id, Number(id))).run();
            }
            
            if (warrantyDays > 0) {
                db.drizzle.update(serviceOrders).set({
                    warranty_end_date: sql`datetime('now', '+' || ${warrantyDays} || ' days')`
                }).where(eq(serviceOrders.id, Number(id))).run();
            }
        }
        
        return true;
    })();
}

function updateServiceDetails(id: number | string, data: Partial<ServiceOrder>) {
    const setValues: Record<string, unknown> = {
        updated_at: sql`CURRENT_TIMESTAMP`
    };
    
    if (data.diagnosis_result !== undefined) setValues.diagnosis_result = data.diagnosis_result;
    if (data.actions_taken !== undefined) setValues.actions_taken = data.actions_taken;
    if (data.technician_notes !== undefined) setValues.technician_notes = data.technician_notes;
    
    if (data.customer_id !== undefined) setValues.customer_id = data.customer_id;
    if (data.device_id !== undefined) setValues.device_id = data.device_id;
    if (data.customer_complaint !== undefined) setValues.customer_complaint = data.customer_complaint;
    if (data.accessories !== undefined) setValues.accessories = data.accessories;
    if (data.physical_condition !== undefined) setValues.physical_condition = data.physical_condition;
    if (data.estimated_completion_date !== undefined) setValues.estimated_completion_date = data.estimated_completion_date;
    
    db.drizzle.update(serviceOrders).set(setValues).where(eq(serviceOrders.id, Number(id))).run();
    
    return true;
}

function deleteService(id: number | string) {
    return db.transaction(() => {
        db.drizzle.update(serviceOrders).set({ deleted_at: sql`CURRENT_TIMESTAMP` }).where(eq(serviceOrders.id, Number(id))).run();
        
        return true;
    })();
}

// Warranty Logic
function checkWarranty(deviceId: number | string) {
    return db.drizzle.select({ ticket_number: serviceOrders.ticket_number, warranty_end_date: serviceOrders.warranty_end_date })
        .from(serviceOrders)
        .where(and(
            eq(serviceOrders.device_id, Number(deviceId)),
            isNull(serviceOrders.deleted_at),
            isNotNull(serviceOrders.warranty_end_date),
            gte(serviceOrders.warranty_end_date, sql`datetime('now')`)
        ))
        .orderBy(desc(serviceOrders.warranty_end_date))
        .limit(1)
        .get() || null;
}

export { 
    generateTicketNumber,
    getServices,
    getServiceById,
    getServiceByTicketNumber,
    getServiceStatusHistory,
    addService,
    updateServiceStatus,
    updateServiceDetails,
    deleteService,
    checkWarranty
 };

