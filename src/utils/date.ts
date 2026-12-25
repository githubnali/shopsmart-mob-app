const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "12 Jan, 2023" */
export function formatDate(time: number) {
  const d = new Date(time);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
}

/** "Thursday" */
export const formatWeekday = (time: number) => DAYS[new Date(time).getDay()];

/** "Thu, 2:00 PM" */
export const formatDayAndTime = (time: number) => `${formatWeekday(time).slice(0, 3)}, ${formatTime(time)}`;

/** "2:00 PM" */
export function formatTime(time: number) {
  const d = new Date(time);
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${d.getHours() % 12 || 12}:${minutes} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** "7:00 PM, 13 Jan" */
export function formatTimeAndDay(time: number) {
  const d = new Date(time);
  return `${formatTime(time)}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** The moment `days` from today (negative = in the past) at the given time of day. */
export function dayFromNow(days: number, hours: number, minutes = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d.getTime();
}
