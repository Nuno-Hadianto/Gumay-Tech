import { Device } from '../shared/types';
import db from '../database/db';
import {  devices, customers, serviceOrders  } from '../database/drizzleSchema';
import {  eq, like, or, and, isNull, desc, asc, sql  } from 'drizzle-orm';

function getDevices(searchQuery = '', sortBy = 'name_asc'): Device[] {
    const baseQuery = db.drizzle.select({
        id: devices.id,
        customer_id: devices.customer_id,
        device_type: devices.device_type,
        brand: devices.brand,
        model: devices.model,
        serial_number: devices.serial_number,
        color: devices.color,
        notes: devices.notes,
        created_at: devices.created_at,
        updated_at: devices.updated_at,
        customer_name: customers.name,
        customer_phone: customers.phone
    }).from(devices).innerJoin(customers, eq(devices.customer_id, customers.id));

    let query = baseQuery;
    if (searchQuery) {
        const queryStr = `%${searchQuery}%`;
        query = baseQuery.where(
            and(
                or(
                    like(devices.brand, queryStr),
                    like(devices.model, queryStr),
                    like(devices.serial_number, queryStr),
                    like(customers.name, queryStr)
                ),
                isNull(devices.deleted_at)
            )
        ) as unknown as typeof baseQuery;
    } else {
        query = baseQuery.where(isNull(devices.deleted_at)) as unknown as typeof baseQuery;
    }
    
    switch (sortBy) {
        case 'name_asc':
            return query.orderBy(asc(devices.brand), asc(devices.model)).all();
        case 'name_desc':
            return query.orderBy(desc(devices.brand), desc(devices.model)).all();
        case 'id_desc':
            return query.orderBy(desc(devices.id)).all();
        case 'id_asc':
            return query.orderBy(asc(devices.id)).all();
        default:
            return query.orderBy(desc(devices.id)).all();
    }
}

function getDeviceById(id: number | string) {
    return db.drizzle.select().from(devices).where(and(eq(devices.id, Number(id)), isNull(devices.deleted_at))).get();
}

function getDevicesByCustomerId(customerId: number | string) {
    return db.drizzle.select().from(devices)
        .where(and(eq(devices.customer_id, Number(customerId)), isNull(devices.deleted_at)))
        .orderBy(desc(devices.id)).all();
}

function addDevice(data: Device) {
    const { customer_id, device_type, brand, model, serial_number, color, notes } = data;
    const result = db.drizzle.insert(devices).values({
        customer_id, device_type, brand, model, serial_number, color, notes
    }).run();
    return result.lastInsertRowid;
}

function updateDevice(id: number | string, data: Partial<Device>) {
    const setValues: Record<string, unknown> = { updated_at: sql`CURRENT_TIMESTAMP` };
    if (data.customer_id !== undefined) setValues.customer_id = data.customer_id;
    if (data.device_type !== undefined) setValues.device_type = data.device_type;
    if (data.brand !== undefined) setValues.brand = data.brand;
    if (data.model !== undefined) setValues.model = data.model;
    if (data.serial_number !== undefined) setValues.serial_number = data.serial_number;
    if (data.color !== undefined) setValues.color = data.color;
    if (data.notes !== undefined) setValues.notes = data.notes;
    db.drizzle.update(devices).set(setValues).where(eq(devices.id, Number(id))).run();
    return true;
}

function checkDeviceHasServiceOrders(id: number | string) {
    const result = db.drizzle.select({ count: sql`count(*)` }).from(serviceOrders)
        .where(eq(serviceOrders.device_id, Number(id))).get();
    return result.count > 0;
}

function deleteDevice(id: number | string) {
    db.drizzle.update(devices).set({ deleted_at: sql`CURRENT_TIMESTAMP` }).where(eq(devices.id, Number(id))).run();
    return true;
}

export { 
    getDevices,
    getDeviceById,
    getDevicesByCustomerId,
    addDevice,
    updateDevice,
    checkDeviceHasServiceOrders,
    deleteDevice
 };

