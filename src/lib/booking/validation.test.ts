import { validateBooking } from './validation'

const valid = {
  date: '2027-01-05',
  time: '09:00',
  name: ' Anna ',
  email: 'Anna@Example.de',
  phone: '+49 171 1234567',
  breed: 'Golden Retriever',
  services: ['a', 'a', 'b'],
  message: '',
}

describe('validateBooking', () => {
  it('accepts and cleans a complete request', () => {
    const { data, errors } = validateBooking(valid)
    expect(errors).toEqual({})
    expect(data).toMatchObject({ name: 'Anna', email: 'anna@example.de', services: ['a', 'b'] })
  })

  it('reports missing and invalid fields', () => {
    const { errors } = validateBooking({ email: 'x', phone: 'abc', services: [] })
    expect(Object.keys(errors).sort()).toEqual([
      'breed',
      'date',
      'email',
      'name',
      'phone',
      'services',
    ])
  })

  it('limits the length', () => {
    expect(validateBooking({ ...valid, message: 'x'.repeat(2001) }).errors.message).toBeDefined()
  })
})
