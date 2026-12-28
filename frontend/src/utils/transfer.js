import { getKstDate, getKstHour } from './date.js'

const CANCEL_HOUR = 17 // 경기 당일 이 시각(한국 시간)까지 양도완료 처리 안 되면 취소로 간주

export function isTransferExpired(transfer, now = new Date()) {
  if (transfer.isSold) return false
  const today = getKstDate(now)
  if (transfer.gameDate < today) return true
  if (transfer.gameDate === today) return getKstHour(now) >= CANCEL_HOUR
  return false
}
