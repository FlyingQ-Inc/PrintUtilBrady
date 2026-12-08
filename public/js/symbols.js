// Built-in monochrome vector symbol library for PrintUtilBrady
// (electrical, telecom/fiber, safety, PPE, and directional markers).

export const LABEL_SYMBOLS = [
  { id: "none", label: "None", category: "None" },
  { id: "warning", label: "Warning Triangle", category: "Safety" },
  { id: "high-voltage", label: "High Voltage / Shock", category: "Electrical" },
  { id: "ground", label: "Earth Ground", category: "Electrical" },
  { id: "dc-power", label: "DC Power (-48V)", category: "Electrical" },
  { id: "battery", label: "Battery / UPS", category: "Electrical" },
  { id: "laser", label: "Fiber / Laser Hazard", category: "Telecom" },
  { id: "network", label: "Network / Ethernet", category: "Telecom" },
  { id: "rf-antenna", label: "RF / Wireless", category: "Telecom" },
  { id: "lockout", label: "Lockout / Tagout", category: "Safety" },
  { id: "fire", label: "Flammable / Fire", category: "Safety" },
  { id: "ppe-eye", label: "Eye Protection", category: "Safety" },
  { id: "no-entry", label: "Prohibited / Do Not", category: "Safety" },
  { id: "arrow-right", label: "Flow Arrow Right", category: "Arrows" },
  { id: "arrow-left", label: "Flow Arrow Left", category: "Arrows" },
  { id: "arrow-both", label: "Bi-Directional Arrow", category: "Arrows" },
  { id: "check", label: "Verified / Check", category: "Status" },
  { id: "wrench", label: "Service / Maintenance", category: "Status" },
];

export function drawSymbolToCanvas(ctx, symbolId, x, y, size, color = "#000000") {
  if (!symbolId || symbolId === "none" || size <= 2) return;
  ctx.save();
  ctx.translate(x, y);
  const s = size;
  const cx = s / 2;
  const cy = s / 2;
  const lw = Math.max(1.5, s * 0.085);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (symbolId) {
    case "warning": {
      ctx.beginPath();
      ctx.moveTo(cx, s * 0.08);
      ctx.lineTo(s * 0.92, s * 0.88);
      ctx.lineTo(s * 0.08, s * 0.88);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, s * 0.34);
      ctx.lineTo(cx, s * 0.62);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, s * 0.74, Math.max(1.5, s * 0.055), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "high-voltage": {
      ctx.beginPath();
      ctx.moveTo(s * 0.56, s * 0.06);
      ctx.lineTo(s * 0.24, s * 0.52);
      ctx.lineTo(s * 0.48, s * 0.52);
      ctx.lineTo(s * 0.38, s * 0.94);
      ctx.lineTo(s * 0.76, s * 0.42);
      ctx.lineTo(s * 0.52, s * 0.42);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "ground": {
      ctx.beginPath();
      ctx.moveTo(cx, s * 0.12);
      ctx.lineTo(cx, s * 0.52);
      ctx.moveTo(s * 0.16, s * 0.52);
      ctx.lineTo(s * 0.84, s * 0.52);
      ctx.moveTo(s * 0.28, s * 0.69);
      ctx.lineTo(s * 0.72, s * 0.69);
      ctx.moveTo(s * 0.4, s * 0.86);
      ctx.lineTo(s * 0.6, s * 0.86);
      ctx.stroke();
      break;
    }
    case "dc-power": {
      ctx.beginPath();
      ctx.moveTo(s * 0.12, s * 0.36);
      ctx.lineTo(s * 0.88, s * 0.36);
      ctx.moveTo(s * 0.12, s * 0.64);
      ctx.lineTo(s * 0.3, s * 0.64);
      ctx.moveTo(s * 0.41, s * 0.64);
      ctx.lineTo(s * 0.59, s * 0.64);
      ctx.moveTo(s * 0.7, s * 0.64);
      ctx.lineTo(s * 0.88, s * 0.64);
      ctx.stroke();
      break;
    }
    case "battery": {
      ctx.strokeRect(s * 0.1, s * 0.26, s * 0.72, s * 0.48);
      ctx.fillRect(s * 0.82, s * 0.4, s * 0.1, s * 0.2);
      ctx.fillRect(s * 0.18, s * 0.34, s * 0.2, s * 0.32);
      ctx.fillRect(s * 0.44, s * 0.34, s * 0.2, s * 0.32);
      break;
    }
    case "laser": {
      ctx.beginPath();
      ctx.arc(cx * 0.72, cy, s * 0.11, 0, Math.PI * 2);
      ctx.fill();
      for (let a = 0; a < 8; a++) {
        const ang = (a * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx * 0.72 + Math.cos(ang) * s * 0.17, cy + Math.sin(ang) * s * 0.17);
        ctx.lineTo(cx * 0.72 + Math.cos(ang) * s * 0.34, cy + Math.sin(ang) * s * 0.34);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx * 0.72 + s * 0.14, cy);
      ctx.lineTo(s * 0.94, cy);
      ctx.stroke();
      break;
    }
    case "network": {
      ctx.strokeRect(s * 0.36, s * 0.1, s * 0.28, s * 0.22);
      ctx.strokeRect(s * 0.1, s * 0.68, s * 0.26, s * 0.22);
      ctx.strokeRect(s * 0.64, s * 0.68, s * 0.26, s * 0.22);
      ctx.beginPath();
      ctx.moveTo(cx, s * 0.32);
      ctx.lineTo(cx, s * 0.5);
      ctx.moveTo(s * 0.23, s * 0.5);
      ctx.lineTo(s * 0.77, s * 0.5);
      ctx.moveTo(s * 0.23, s * 0.5);
      ctx.lineTo(s * 0.23, s * 0.68);
      ctx.moveTo(s * 0.77, s * 0.5);
      ctx.lineTo(s * 0.77, s * 0.68);
      ctx.stroke();
      break;
    }
    case "rf-antenna": {
      ctx.beginPath();
      ctx.arc(cx, s * 0.45, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, s * 0.52);
      ctx.lineTo(cx, s * 0.9);
      ctx.moveTo(s * 0.32, s * 0.9);
      ctx.lineTo(s * 0.68, s * 0.9);
      ctx.stroke();
      for (const r of [0.22, 0.36]) {
        ctx.beginPath();
        ctx.arc(cx, s * 0.45, s * r, -Math.PI * 0.78, -Math.PI * 0.22);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, s * 0.45, s * r, Math.PI * 0.22, Math.PI * 0.78);
        ctx.stroke();
      }
      break;
    }
    case "lockout": {
      ctx.strokeRect(s * 0.2, s * 0.44, s * 0.6, s * 0.46);
      ctx.beginPath();
      ctx.arc(cx, s * 0.44, s * 0.2, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, s * 0.64, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, s * 0.68);
      ctx.lineTo(cx, s * 0.8);
      ctx.stroke();
      break;
    }
    case "fire": {
      ctx.beginPath();
      ctx.moveTo(cx, s * 0.1);
      ctx.quadraticCurveTo(s * 0.85, s * 0.42, s * 0.76, s * 0.74);
      ctx.quadraticCurveTo(cx, s * 0.96, s * 0.24, s * 0.74);
      ctx.quadraticCurveTo(s * 0.15, s * 0.46, cx, s * 0.1);
      ctx.stroke();
      break;
    }
    case "ppe-eye": {
      ctx.beginPath();
      ctx.moveTo(s * 0.1, cy);
      ctx.quadraticCurveTo(cx, s * 0.18, s * 0.9, cy);
      ctx.quadraticCurveTo(cx, s * 0.82, s * 0.1, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "no-entry": {
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.22, s * 0.22);
      ctx.lineTo(s * 0.78, s * 0.78);
      ctx.stroke();
      break;
    }
    case "arrow-right": {
      ctx.beginPath();
      ctx.moveTo(s * 0.1, cy);
      ctx.lineTo(s * 0.84, cy);
      ctx.moveTo(s * 0.56, s * 0.22);
      ctx.lineTo(s * 0.86, cy);
      ctx.lineTo(s * 0.56, s * 0.78);
      ctx.stroke();
      break;
    }
    case "arrow-left": {
      ctx.beginPath();
      ctx.moveTo(s * 0.9, cy);
      ctx.lineTo(s * 0.16, cy);
      ctx.moveTo(s * 0.44, s * 0.22);
      ctx.lineTo(s * 0.14, cy);
      ctx.lineTo(s * 0.44, s * 0.78);
      ctx.stroke();
      break;
    }
    case "arrow-both": {
      ctx.beginPath();
      ctx.moveTo(s * 0.14, cy);
      ctx.lineTo(s * 0.86, cy);
      ctx.moveTo(s * 0.34, s * 0.26);
      ctx.lineTo(s * 0.12, cy);
      ctx.lineTo(s * 0.34, s * 0.74);
      ctx.moveTo(s * 0.66, s * 0.26);
      ctx.lineTo(s * 0.88, cy);
      ctx.lineTo(s * 0.66, s * 0.74);
      ctx.stroke();
      break;
    }
    case "check": {
      ctx.beginPath();
      ctx.moveTo(s * 0.16, s * 0.54);
      ctx.lineTo(s * 0.4, s * 0.78);
      ctx.lineTo(s * 0.86, s * 0.24);
      ctx.stroke();
      break;
    }
    case "wrench": {
      ctx.beginPath();
      ctx.arc(s * 0.3, s * 0.3, s * 0.16, Math.PI * 0.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.42, s * 0.42);
      ctx.lineTo(s * 0.84, s * 0.84);
      ctx.stroke();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}
