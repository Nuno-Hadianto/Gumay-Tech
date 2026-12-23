import { ServiceOrder } from '../shared/types';
import * as serviceRepository from '../repositories/serviceRepository';
import {  ServiceOrderSchema, ServiceOrderUpdateSchema, validateData  } from '../src/utils/validators';

function getServices(searchQuery: string = '', page: number = 1, limit: number = 50, technicianFilter?: string, sortBy: string = 'name_asc') {
    return serviceRepository.getServices(searchQuery, page, limit, technicianFilter, sortBy);
}

function getServiceById(id: number | string) {
    return serviceRepository.getServiceById(id);
}

function getServiceByTicketNumber(ticketNumber: string) {
    return serviceRepository.getServiceByTicketNumber(ticketNumber);
}

function getServiceStatusHistory(serviceOrderId: number) {
    return serviceRepository.getServiceStatusHistory(serviceOrderId);
}

function addService(data: ServiceOrder) {
    const validData = validateData(ServiceOrderSchema, data) as ServiceOrder;
    return serviceRepository.addService(validData);
}

function updateServiceStatus(id: number, status: string, notes: string, warrantyDays: number = 0) {
    return serviceRepository.updateServiceStatus(id, status, notes, warrantyDays);
}

function updateServiceDetails(id: number | string, data: Partial<ServiceOrder>) {
    const validData = validateData(ServiceOrderUpdateSchema, data) as Partial<ServiceOrder>;
    return serviceRepository.updateServiceDetails(id, validData);
}

function deleteService(id: number | string) {
    return serviceRepository.deleteService(id);
}



function checkWarranty(deviceId: number) {
    return serviceRepository.checkWarranty(deviceId);
}

export { 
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
