import { COLORS } from '../theme';
import { PriceItem } from '../types';
import { formatDateDMY } from './dateFormat';

interface WebRateCardParams {
  title: string;
  updatedAt: string | null;
  prices: PriceItem[];
  appName: string;
  whatsappNumber?: string;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates a crisp 2x PNG rate card using HTML5 Canvas on web/laptop
 * and shares it via Web Share API (if available) or downloads the PNG.
 */
export async function shareRateCardOnWeb(params: WebRateCardParams): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const rows = [...params.prices].sort((a, b) => b.count - a.count);
  const scale = 2;
  const W = 440;
  const padX = 24;
  const headerH = 104;
  const tableHeaderH = 38;
  const rowH = 48;
  const footerH = 68;
  const H = headerH + tableHeaderH + rows.length * rowH + 16 + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.scale(scale, scale);

  // White card background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Top ocean-blue accent bar
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(0, 0, W, 6);

  // LIVE pill
  roundRect(ctx, padX, 22, 54, 22, 11);
  ctx.fillStyle = COLORS.successBg;
  ctx.fill();
  ctx.strokeStyle = COLORS.successBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(padX + 12, 33, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.success;
  ctx.fill();

  ctx.fillStyle = COLORS.success;
  ctx.font = '800 10px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LIVE', padX + 21, 33.5);

  // Date only (minimal beside LIVE badge)
  const dateStr = formatDateDMY(params.updatedAt || new Date());
  ctx.fillStyle = COLORS.primaryDark;
  ctx.font = '700 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(dateStr, padX + 64, 33.5);

  // Title
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(params.title, padX, 70);

  // Right-side brand tag
  roundRect(ctx, W - padX - 88, 52, 88, 30, 9);
  ctx.fillStyle = COLORS.surface;
  ctx.fill();
  ctx.strokeStyle = COLORS.divider;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = COLORS.primaryDark;
  ctx.font = '800 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(params.appName, W - padX - 44, 67.5);

  // Table header
  const thY = headerH;
  roundRect(ctx, padX, thY, W - padX * 2, tableHeaderH, 9);
  ctx.fillStyle = COLORS.surface;
  ctx.fill();

  ctx.fillStyle = COLORS.textMuted;
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('COUNT', padX + 12, thY + tableHeaderH / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText('PRICE (₹/KG)', W - padX - 118, thY + tableHeaderH / 2 + 0.5);
  ctx.fillText('CHANGE', W - padX - 12, thY + tableHeaderH / 2 + 0.5);

  // Table rows
  rows.forEach((item, idx) => {
    const y = thY + tableHeaderH + 4 + idx * rowH;
    if (idx % 2 === 1) {
      ctx.fillStyle = 'rgba(245, 249, 252, 0.75)';
      ctx.fillRect(padX, y, W - padX * 2, rowH);
    }

    const delta = item.previousPrice ? item.price - item.previousPrice : 0;
    const priceColor =
      delta > 0 ? COLORS.success : delta < 0 ? COLORS.danger : COLORS.primaryDark;
    const badgeBg =
      delta > 0 ? COLORS.successBg : delta < 0 ? COLORS.dangerBg : COLORS.neutralBg;
    const badgeBorder =
      delta > 0 ? COLORS.successBorder : delta < 0 ? COLORS.dangerBorder : COLORS.divider;
    const badgeText =
      delta > 0
        ? `▲ +₹ ${delta}`
        : delta < 0
          ? `▼ -₹ ${Math.abs(delta)}`
          : `— ₹ 0`;

    const label = `${item.countLabel || (item.count === 30 ? '20-30' : item.count)} Count`;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.text;
    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(label, padX + 12, y + rowH / 2 + 0.5);

    ctx.textAlign = 'right';
    ctx.fillStyle = priceColor;
    ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`₹ ${item.price}`, W - padX - 118, y + rowH / 2 + 0.5);

    // Delta pill
    const pillW = 80;
    const pillH = 26;
    const pillX = W - padX - 12 - pillW;
    const pillY = y + (rowH - pillH) / 2;
    roundRect(ctx, pillX, pillY, pillW, pillH, 8);
    ctx.fillStyle = badgeBg;
    ctx.fill();
    ctx.strokeStyle = badgeBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = delta === 0 ? COLORS.textMuted : priceColor;
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(badgeText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);

    // Row divider
    if (idx < rows.length - 1) {
      ctx.fillStyle = COLORS.divider;
      ctx.fillRect(padX + 8, y + rowH - 1, W - padX * 2 - 16, 1);
    }
  });

  // Branded deep-navy footer
  const fy = H - footerH;
  ctx.fillStyle = COLORS.primary;
  ctx.fillRect(0, fy, W, footerH);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(params.appName, padX, fy + footerH / 2 + 0.5);

  if (params.whatsappNumber) {
    const waText = `WhatsApp: +${params.whatsappNumber.replace(/\D/g, '')}`;
    roundRect(ctx, W - padX - 156, fy + 13, 156, 22, 7);
    ctx.fillStyle = COLORS.whatsapp;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(waText, W - padX - 78, fy + 24.5);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#CBE7F5';
  ctx.font = '600 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(dateStr, W - padX, fy + 47);

  // Convert canvas to PNG Blob
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to create image'))), 'image/png', 1);
  });
  const fileName = `mk-aqua-rates-${dateStr}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  // Try native Web Share API with file first (supported on modern browsers/laptops)
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: `${params.appName} - ${params.title}` });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to PNG download if share fails
    }
  }

  // Fallback: instant PNG download on laptop
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
