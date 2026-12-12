// Lightweight DICOM Part-10 Binary Header & Tag Inspector
// Parses the 128-byte preamble, "DICM" magic bytes, and Explicit VR Little Endian metadata tags.

export interface DicomMetadata {
    validDicomPart10: boolean;
    fileName?: string;
    fileSizeBytes: number;
    modality?: string;
    patientName?: string;
    patientId?: string;
    studyDate?: string;
    studyInstanceUid?: string;
    seriesDescription?: string;
    parsedTagsCount: number;
    error?: string;
}

const LONG_VR_SET = new Set(['OB', 'OD', 'OF', 'OL', 'OW', 'SQ', 'UC', 'UR', 'UT', 'UN']);

function readAscii(view: DataView, offset: number, length: number): string {
    const bytes: number[] = [];
    const max = Math.min(view.byteLength, offset + length);
    for (let i = offset; i < max; i++) {
        const b = view.getUint8(i);
        if (b === 0) break;
        bytes.push(b);
    }
    return String.fromCharCode(...bytes).trim();
}

export function parseDicomBuffer(buffer: ArrayBuffer, fileName?: string): DicomMetadata {
    const view = new DataView(buffer);
    if (view.byteLength < 132) {
        return {
            validDicomPart10: false,
            fileName,
            fileSizeBytes: view.byteLength,
            parsedTagsCount: 0,
            error: 'File smaller than 132-byte DICOM Part-10 header.',
        };
    }

    const magic = readAscii(view, 128, 4);
    if (magic !== 'DICM') {
        return {
            validDicomPart10: false,
            fileName,
            fileSizeBytes: view.byteLength,
            parsedTagsCount: 0,
            error: `Missing "DICM" magic bytes at offset 128 (found "${magic}").`,
        };
    }

    const metadata: DicomMetadata = {
        validDicomPart10: true,
        fileName,
        fileSizeBytes: view.byteLength,
        parsedTagsCount: 0,
    };

    let offset = 132;
    let safety = 0;

    while (offset + 8 <= view.byteLength && safety < 200) {
        safety++;
        const group = view.getUint16(offset, true);
        const element = view.getUint16(offset + 2, true);
        const tag = `${group.toString(16).padStart(4, '0').toUpperCase()},${element
            .toString(16)
            .padStart(4, '0')
            .toUpperCase()}`;

        // Stop if we reach Pixel Data (7FE0,0010)
        if (tag === '7FE0,0010') break;

        const vr = String.fromCharCode(view.getUint8(offset + 4), view.getUint8(offset + 5));
        const isAsciiVr = /^[A-Z]{2}$/.test(vr);
        let valueLength = 0;
        let valueOffset = offset + 8;

        if (isAsciiVr) {
            if (LONG_VR_SET.has(vr)) {
                if (offset + 12 > view.byteLength) break;
                valueLength = view.getUint32(offset + 8, true);
                valueOffset = offset + 12;
            } else {
                valueLength = view.getUint16(offset + 6, true);
                valueOffset = offset + 8;
            }
        } else {
            // Implicit VR fallback
            valueLength = view.getUint32(offset + 4, true);
            valueOffset = offset + 8;
        }

        if (valueLength === 0xffffffff || valueOffset + valueLength > view.byteLength) {
            break;
        }

        metadata.parsedTagsCount++;
        const value = readAscii(view, valueOffset, Math.min(valueLength, 128));

        if (tag === '0008,0060') metadata.modality = value;
        else if (tag === '0010,0010') metadata.patientName = value;
        else if (tag === '0010,0020') metadata.patientId = value;
        else if (tag === '0008,0020') metadata.studyDate = value;
        else if (tag === '0020,000D') metadata.studyInstanceUid = value;
        else if (tag === '0008,103E') metadata.seriesDescription = value;

        offset = valueOffset + valueLength;
    }

    return metadata;
}

/** Generate a minimal valid DICOM Part-10 binary fixture in memory for demonstrating parser functionality. */
export function createSyntheticSampleDicomBytes(patientName = 'KUMAR^RAJESH', modality = 'CT'): Uint8Array {
    const tags: Array<{ group: number; elem: number; vr: string; val: string }> = [
        { group: 0x0008, elem: 0x0020, vr: 'DA', val: '20261212' },
        { group: 0x0008, elem: 0x0060, vr: 'CS', val: modality },
        { group: 0x0008, elem: 0x103e, vr: 'LO', val: 'NON-CONTRAST HEAD CT (SYNTHETIC FIXTURE)' },
        { group: 0x0010, elem: 0x0010, vr: 'PN', val: patientName },
        { group: 0x0010, elem: 0x0020, vr: 'LO', val: 'MRN-2024-001' },
        { group: 0x0020, elem: 0x000d, vr: 'UI', val: '1.2.826.0.1.3680043.8.498.10001' },
    ];

    const chunks: Uint8Array[] = [];
    const header = new Uint8Array(132);
    header[128] = 68; // D
    header[129] = 73; // I
    header[130] = 67; // C
    header[131] = 77; // M
    chunks.push(header);

    for (const t of tags) {
        const paddedVal = t.val.length % 2 === 1 ? `${t.val} ` : t.val;
        const valBytes = new TextEncoder().encode(paddedVal);
        const rec = new Uint8Array(8 + valBytes.length);
        const dv = new DataView(rec.buffer);
        dv.setUint16(0, t.group, true);
        dv.setUint16(2, t.elem, true);
        rec[4] = t.vr.charCodeAt(0);
        rec[5] = t.vr.charCodeAt(1);
        dv.setUint16(6, valBytes.length, true);
        rec.set(valBytes, 8);
        chunks.push(rec);
    }

    const totalLen = chunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const c of chunks) {
        out.set(c, pos);
        pos += c.length;
    }
    return out;
}
