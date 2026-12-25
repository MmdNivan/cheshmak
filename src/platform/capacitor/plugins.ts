// ─── پلاگین‌های Capacitor مورد استفاده‌ی چشمک ────────────────────────────────────
// تنها محلی که پکیج‌های @capacitor/* را import می‌کند ( به‌جز فایل‌های همین پوشه ).
// بیلد وب هرگز به این فایل نمی‌رسد؛ انتخاب آداپتور با alias در platform/index.ts انجام می‌شود.

export { App } from '@capacitor/app'
export { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
export { Network } from '@capacitor/network'
export { Share } from '@capacitor/share'
export { FilePicker } from '@capawesome/capacitor-file-picker'
