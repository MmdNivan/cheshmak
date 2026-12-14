import { describe, expect, it } from 'vitest'
import {
  addDays, addMonths, addYears, dateFromISO, diffDays, endOfWeek, isoFromDate,
  isoOf, localTime, monthLength, startOfMonth, startOfWeek, toJalali, weekdayOf,
} from './jalali'

describe('jalali', () => {
  it('converts known gregorian → jalali', () => {
    // ۲۱ مارس ۲۰۲۵ = ۱ فروردین ۱۴۰۴
    expect(isoOf(toJalali(new Date(2025, 2, 21)))).toBe('1404-01-01')
    // ۱۳ سپتامبر ۲۰۰۶ = ۲۲ شهریور ۱۳۸۵
    expect(isoOf(toJalali(new Date(2006, 8, 13)))).toBe('1385-06-22')
    // ۱۳ دسامبر ۲۰۲۶ = ۲۲ آذر ۱۴۰۵
    expect(isoOf(toJalali(new Date(2026, 11, 13)))).toBe('1405-09-22')
    // سال کبیسه: ۲۰ مارس ۲۰۲۵ = ۳۰ اسفند ۱۴۰۳
    expect(isoOf(toJalali(new Date(2025, 2, 20)))).toBe('1403-12-30')
    // ۲۱ مارس ۲۰۲۵ = ۱ فروردین ۱۴۰۴ ( نه ۳۰ اسفند )
    expect(isoOf(toJalali(new Date(2025, 2, 21)))).toBe('1404-01-01')
  })

  it('jalali → gregorian → jalali round-trips', () => {
    const samples = ['1404-01-01', '1405-09-22', '1385-06-22', '1403-12-30', '1403-12-29']
    for (const s of samples) {
      expect(isoFromDate(dateFromISO(s))).toBe(s)
    }
  })

  it('computes localTime on a jalali date', () => {
    const d = localTime('1405-09-22', '09:45')
    expect(isoFromDate(d)).toBe('1405-09-22')
    expect(d.getHours()).toBe(9)
    expect(d.getMinutes()).toBe(45)
  })

  it('computes month lengths', () => {
    expect(monthLength(1404, 1)).toBe(31)
    expect(monthLength(1404, 7)).toBe(30)
    expect(monthLength(1403, 12)).toBe(30) // کبیسه
    expect(monthLength(1404, 12)).toBe(29) // غیر کبیسه
  })

  it('adds days across year boundary', () => {
    expect(addDays('1404-12-29', 1)).toBe('1405-01-01') // ۱۴۰۴ غیر کبیسه
    expect(addDays('1403-12-29', 1)).toBe('1403-12-30') // ۱۴۰۳ کبیسه
  })

  it('adds months with clamping', () => {
    expect(addMonths('1404-06-31', 1)).toBe('1404-07-30')
    expect(addMonths('1404-01-31', 5)).toBe('1404-06-31')
    // ۳۰ اسفند سال کبیسه → ۲۹ اسفند سال بعد
    expect(addYears('1403-12-30', 1)).toBe('1404-12-29')
  })

  it('computes diffs, weeks and months', () => {
    // ۲۲ آذر ۱۴۰۵ = یکشنبه
    expect(weekdayOf(dateFromISO('1405-09-22'))).toBe(1)
    expect(startOfWeek('1405-09-22')).toBe('1405-09-21')
    expect(endOfWeek('1405-09-22')).toBe('1405-09-27')
    expect(diffDays('1405-02-01', '1405-02-11')).toBe(10)
    expect(startOfMonth('1405-09-22')).toBe('1405-09-01')
  })
})
