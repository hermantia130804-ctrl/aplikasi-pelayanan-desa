/**
 * Parser untuk text response MINSOS (chatbot Kemensos via Sociomile).
 * Dipisahkan dari parse-minsos-bansos.ts (yang "use server") karena
 * file "use server" hanya boleh berisi async functions.
 *
 * Parser ini sync, pure function, tidak ada side effect — aman dipakai
 * di server maupun client.
 */

/**
 * Parse text response MINSOS menjadi struktur { desil, bantuan, bpjs }.
 * Parser fleksibel: mencari keyword di seluruh text (case-insensitive).
 */
export function parseMinsosText(text: string): {
  desil: string;
  bantuan: string[];
  bpjs: string;
} {
  // ===== Desil =====
  // Cari pola "desil X" atau "desil: X" di mana X = 1-10.
  let desil = "";
  const desilMatch = text.match(/desil\s*:?\s*(\d{1,2})/i);
  if (desilMatch) {
    const num = parseInt(desilMatch[1], 10);
    if (num >= 1 && num <= 5) {
      desil = `DESIL ${num}`;
    } else if (num >= 6) {
      desil = "DESIL 6-10";
    }
  }

  // ===== Bantuan =====
  // MINSOS biasanya menyebutkan: "BPNT" / "Sembako" / "PKH" / "BLT" / "BST".
  // Mapping:
  //   - "BPNT" atau "Sembako" atau "Bantuan Pangan" → "BPNT"
  //   - "PKH" atau "Keluarga Harapan" → "PKH"
  //   - "BLT" atau "BLT BBM" atau "Bantuan Langsung Tunai" → "BLT"
  //   - kalau tidak ada salah satu → "TIDAK"
  const bantuan: string[] = [];
  if (/bpnt|sembako|bantuan pangan/i.test(text)) {
    bantuan.push("BPNT");
  }
  if (/pkh|keluarga harapan/i.test(text)) {
    bantuan.push("PKH");
  }
  if (/blt\s?(bbm)?|bantuan langsung tunai/i.test(text)) {
    bantuan.push("BLT");
  }
  if (bantuan.length === 0) {
    bantuan.push("TIDAK");
  }

  // ===== BPJS =====
  // MINSOS response kadang menyebut: "PBI" / "BPJS PBI" / "BPJS Mandiri" / dst.
  let bpjs = "TIDAK";
  if (/pbi|bpjs\s*pbi|peserta penerima/i.test(text)) {
    bpjs = "PBI";
  } else if (/mandiri/i.test(text)) {
    bpjs = "MANDIRI";
  } else if (/ketenagakerjaan/i.test(text)) {
    bpjs = "KETENAGAKERJAAN";
  } else if (/jkn[-\s]?kp/i.test(text)) {
    bpjs = "JKN-KP";
  }

  return { desil, bantuan, bpjs };
}
