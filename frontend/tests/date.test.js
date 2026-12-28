import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getKstDate, getKstHour } from '../src/utils/date.js'
import { isTransferExpired } from '../src/utils/transfer.js'

const kst = (s) => new Date(`${s}+09:00`)

test('자정부터 오전 9시 전까지도 한국 날짜를 반환한다', () => {
  assert.equal(getKstDate(kst('2026-08-25T23:59:59')), '2026-08-25')
  assert.equal(getKstDate(kst('2026-08-26T00:00:00')), '2026-08-26')
  assert.equal(getKstDate(kst('2026-08-26T08:59:59')), '2026-08-26')
  assert.equal(getKstDate(kst('2026-08-26T09:00:00')), '2026-08-26')
})

test('연도가 바뀌는 새벽에도 날짜가 맞다', () => {
  assert.equal(getKstDate(kst('2027-01-01T00:30:00')), '2027-01-01')
})

test('시각도 한국 시간 기준이다', () => {
  assert.equal(getKstHour(kst('2026-08-26T00:30:00')), 0)
  assert.equal(getKstHour(kst('2026-08-26T17:00:00')), 17)
})

test('양도글은 경기 당일 17시에 만료되고 다음 날 아침에 되살아나지 않는다', () => {
  const transfer = { isSold: false, gameDate: '2026-08-25' }
  assert.equal(isTransferExpired(transfer, kst('2026-08-25T08:30:00')), false)
  assert.equal(isTransferExpired(transfer, kst('2026-08-25T16:59:59')), false)
  assert.equal(isTransferExpired(transfer, kst('2026-08-25T17:00:00')), true)
  assert.equal(isTransferExpired(transfer, kst('2026-08-26T08:30:00')), true)
})

test('양도완료된 글은 만료로 보지 않는다', () => {
  assert.equal(isTransferExpired({ isSold: true, gameDate: '2026-08-25' }, kst('2026-08-26T08:30:00')), false)
})
