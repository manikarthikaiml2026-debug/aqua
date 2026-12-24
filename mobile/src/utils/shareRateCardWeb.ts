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
 * Generates a royal gold-framed 2x PNG market bulletin using HTML5 Canvas
 * and shares via Web Share API (if supported) or downloads the PNG.
 */
export async function shareRateCardOnWeb(
  params: WebRateCardParams
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const rows = [...params.prices].sort((a, b) => b.count - a.count);
  const scale = 2;
  const W = 440;
  const padX = 24;
  const headerH = 104;
  const tableHeaderH = 38;
  const rowH = 44;
  const footerH = 62;
  const H = headerH + tableHeaderH + rows.length * rowH + 14 + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.scale(scale, scale);

  // Clean white card canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Royal Navy -> Midnight Gradient Header
  const headerGrad = ctx.createLinearGradient(0, 0, W, headerH);
  headerGrad.addColorStop(0, '#041122');
  headerGrad.addColorStop(0.55, '#0B2545');
  headerGrad.addColorStop(1, '#143D6E');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, W, headerH);

  // Champagne-Gold crest line beneath header
  const goldGrad = ctx.createLinearGradient(0, 0, W, 0);
  goldGrad.addColorStop(0, '#B45309');
  goldGrad.addColorStop(0.5, '#FDE68A');
  goldGrad.addColorStop(1, '#B45309');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(0, headerH - 3, W, 3);

  // LIVE pill
  roundRect(ctx, padX, 20, 54, 22, 11);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
  ctx.fill();
  ctx.strokeStyle = '#6EE7B7';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(padX + 12, 31, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#6EE7B7';
  ctx.fill();

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '800 10px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LIVE', padX + 21, 31.5);

  // Minimal date beside LIVE
  const dateStr = formatDateDMY(params.updatedAt || new Date());
  ctx.fillStyle = '#FDE68A';
  ctx.font = '700 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(dateStr, padX + 64, 31.5);

  // Royal serif title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px Georgia, "Times New Roman", serif';
  ctx.fillText(params.title, padX, 68);

  // Highlighted blue MK Aqua badge on right
  roundRect(ctx, W - padX - 92, 49, 92, 30, 9);
  ctx.fillStyle = '#0284C7';
  ctx.fill();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(params.appName, W - padX - 46, 64.5);

  // Warm Ivory table header strip
  const thY = headerH;
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, thY, W, tableHeaderH);
  ctx.fillStyle = '#FDE68A';
  ctx.fillRect(padX, thY + tableHeaderH - 1.5, W - padX * 2, 1.5);

  ctx.fillStyle = '#B45309';
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('COUNT', padX + 8, thY + tableHeaderH / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText('PRICE (₹/KG)', W - padX - 114, thY + tableHeaderH / 2 + 0.5);
  ctx.fillText('CHANGE', W - padX - 8, thY + tableHeaderH / 2 + 0.5);

  // Table rows
  rows.forEach((item, idx) => {
    const y = thY + tableHeaderH + 4 + idx * rowH;
    const delta = item.previousPrice ? item.price - item.previousPrice : 0;
    const priceColor =
      delta > 0 ? '#059669' : delta < 0 ? COLORS.danger : '#047857';
    const badgeBg =
      delta > 0 ? COLORS.successBg : delta < 0 ? COLORS.dangerBg : 'transparent';
    const badgeBorder =
      delta > 0 ? COLORS.successBorder : delta < 0 ? COLORS.dangerBorder : 'transparent';
    const badgeText =
      delta > 0
        ? `▲ +₹ ${delta}`
        : delta < 0
          ? `▼ -₹ ${Math.abs(delta)}`
          : `— ₹ 0`;

    const label = `${item.countLabel || (item.count === 30 ? '20-30' : item.count)} Count`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0B2545';
    ctx.font = '700 14.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(label, padX + 8, y + rowH / 2 + 0.5);

    ctx.textAlign = 'right';
    ctx.fillStyle = priceColor;
    ctx.font = '800 17.5px system-ui, sans-serif';
    ctx.fillText(`₹ ${item.price}`, W - padX - 114, y + rowH / 2 + 0.5);

    if (delta !== 0) {
      const pillW = 78;
      const pillH = 24;
      const pillX = W - padX - 8 - pillW;
      const pillY = y + (rowH - pillH) / 2;
      roundRect(ctx, pillX, pillY, pillW, pillH, 7);
      ctx.fillStyle = badgeBg;
      ctx.fill();
      ctx.strokeStyle = badgeBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = priceColor;
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.fillText(badgeText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
    } else {
      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.textMuted;
      ctx.font = '600 11.5px system-ui, sans-serif';
      ctx.fillText(badgeText, W - padX - 12, y + rowH / 2 + 0.5);
    }

    if (idx < rows.length - 1) {
      ctx.fillStyle = COLORS.divider;
      ctx.fillRect(padX + 6, y + rowH - 1, W - padX * 2 - 12, 1);
    }
  });

  // Royal Navy Footer with metallic gold top border
  const fy = H - footerH;
  ctx.fillStyle = '#0B2545';
  ctx.fillRect(0, fy, W, footerH);
  ctx.fillStyle = goldGrad;
  ctx.fillRect(0, fy, W, 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 16px Georgia, "Times New Roman", serif';
  ctx.fillText(params.appName, padX, fy + footerH / 2 + 1);

  if (params.whatsappNumber) {
    const waText = `WhatsApp: +${params.whatsappNumber.replace(/\D/g, '')}`;
    roundRect(ctx, W - padX - 156, fy + 10, 156, 22, 7);
    ctx.fillStyle = COLORS.whatsapp;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(waText, W - padX - 78, fy + 21.5);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '600 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(dateStr, W - padX, fy + 44);

  // Thin outer royal-gold frame
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to create image'))), 'image/png', 1);
  });
  const fileName = `mk-aqua-rates-${dateStr}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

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
    }
  }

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
