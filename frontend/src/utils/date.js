const KST_OFFSET_MS = 9 * 60 * 60 * 1000

// 한국은 서머타임이 없어서 UTC+9 고정으로 계산해도 안전함.
// 경기 날짜가 전부 한국 기준이라, 기기 시간대와 상관없이 KST로 맞춘다.
function toKst(date) {
  return new Date(date.getTime() + KST_OFFSET_MS)
}

/** 한국 시간 기준 날짜 (YYYY-MM-DD) */
export function getKstDate(date = new Date()) {
  return toKst(date).toISOString().slice(0, 10)
}

/** 한국 시간 기준 시 (0~23) */
export function getKstHour(date = new Date()) {
  return toKst(date).getUTCHours()
}
