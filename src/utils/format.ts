export function formatRupiah(nominal: number): string {
  const isNegatif = nominal < 0;
  const angkaBulat = Math.round(Math.abs(nominal));
  const formatted = angkaBulat
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${isNegatif ? '-Rp ' : 'Rp '}${formatted}`;
}

export function formatInputRibuan(text: string): string {
  const digits = text.replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseInputRibuan(text: string): number {
  const digits = text.replace(/\D/g, '');
  if (!digits) return 0;
  return parseInt(digits, 10) || 0;
}