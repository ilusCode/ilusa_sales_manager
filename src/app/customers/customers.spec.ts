import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { HistoryService } from '../history/history.service';
import { isEmail, parsePhone, phoneText } from './customer';
import { CustomersService } from './customers.service';

const data = {
  name: 'Ana López',
  phone: '5512345678',
  email: 'ana@ejemplo.com',
  address: 'Calle 1',
};

it('parses phones written in different ways', async () => {
  for (const t of ['5512345678', '55 1234 5678', '(55) 1234-5678', '+52 55 1234 5678']) {
    expect(parsePhone(t)).toBe('5512345678');
  }
  for (const t of ['', '123', '55123456789', 'abc5512345678']) {
    expect(parsePhone(t)).toBeUndefined();
  }
  expect(phoneText('5512345678')).toBe('55 1234 5678');
  expect(phoneText('2221234567')).toBe('222 123 4567');
});

it('recognizes emails', async () => {
  for (const email of ['a@b.mx', 'a.b@c.com.mx', 'a@b.c']) expect(isEmail(email)).toBe(true);
  for (const text of ['', 'a@b', 'a b@c.mx', '@c.mx', 'a@@b.mx', 'a@.mx', 'a@b.', 'a@b.m x']) {
    expect(isEmail(text)).toBe(false);
  }
});

describe('CustomersService', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  it('adds, updates and removes, and keeps it on reload', async () => {
    const { id } = await TestBed.inject(CustomersService).add(data);
    await open(api);
    const service = TestBed.inject(CustomersService);
    expect(service.get(id)).toMatchObject(data);
    const other = await service.add({ ...data, name: 'Luis' });
    await service.update(id, { ...data, phone: '', email: 'a@b.mx' });
    expect(service.get(id)).toMatchObject({ phone: '', email: 'a@b.mx' });
    expect(service.get(other.id)).toEqual(other);
    await service.remove(id);
    await open(api);
    expect(TestBed.inject(CustomersService).customers()).toEqual([other]);
  });

  it('records the changes in the history without personal data', async () => {
    const service = TestBed.inject(CustomersService);
    const { id } = await service.add(data);
    await service.update(id, data);
    await service.update(id, { ...data, phone: '5587654321', address: '' });
    await service.remove(id);
    const entries = TestBed.inject(HistoryService).entries();
    expect(entries.map((m) => [m.type, m.detail])).toEqual([
      ['customerAdded', undefined],
      ['customerUpdated', 'Cambió: Teléfono, Dirección'],
      ['customerRemoved', undefined],
    ]);
    // The exact values: a pattern of digits could also turn up in a random id.
    const saved = JSON.stringify(api.data.history);
    for (const personal of [data.email, data.phone, '5587654321', data.address]) {
      expect(saved).not.toContain(personal);
    }
  });

  it('detects duplicate customers by name and phone', async () => {
    const service = TestBed.inject(CustomersService);
    const { id } = await service.add(data);
    expect(service.duplicate({ ...data, name: ' ana lopez ' })).toBe(true);
    expect(service.duplicate(data, id)).toBe(false);
    expect(service.duplicate({ ...data, phone: '' })).toBe(false);
  });
});
