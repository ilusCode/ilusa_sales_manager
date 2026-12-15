import { TestBed } from '@angular/core/testing';
import { Customer, CustomerData } from '../customers/customer';
import { CustomersService } from '../customers/customers.service';
import { InventoryService } from '../inventory/inventory.service';
import { Product, ProductInput } from '../inventory/product';

/** Adds a mug of $20 that cost $10, of which there are 10, unless `data` says otherwise; for tests. */
export function addProduct(data: Partial<ProductInput> = {}): Promise<Product> {
  return TestBed.inject(InventoryService).add({
    name: 'Taza',
    category: 'Hogar',
    description: '',
    cost: 10,
    price: 20,
    stock: 10,
    minStock: 0,
    ...data,
  });
}

/** Adds a customer called Ana, unless `data` says otherwise; for tests. */
export function addCustomer(data: Partial<CustomerData> = {}): Promise<Customer> {
  return TestBed.inject(CustomersService).add({
    name: 'Ana',
    phone: '',
    email: '',
    address: '',
    ...data,
  });
}
