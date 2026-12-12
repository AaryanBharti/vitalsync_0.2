'use client';
import { useState } from 'react';
import { FileCode, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
    createSyntheticSampleDicomBytes,
    DicomMetadata,
    parseDicomBuffer,
} from '@/lib/dicom/parser';

export default function DicomInspector({ patientName }: { patientName?: string }) {
    const [result, setResult] = useState<DicomMetadata | null>(null);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const buf = await file.arrayBuffer();
        setResult(parseDicomBuffer(buf, file.name));
    };

    const handleTestFixture = () => {
        const bytes = createSyntheticSampleDicomBytes(
            (patientName || 'KUMAR^RAJESH').toUpperCase().replace(/\s+/g, '^'),
            'CT'
        );
        setResult(parseDicomBuffer(bytes.buffer as ArrayBuffer, 'synthetic_part10_fixture.dcm'));
    };

    return (
        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <FileCode size={15} className="text-teal-700" />
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        DICOM Part-10 Header Inspector
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <label className="cursor-pointer text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center gap-1">
                        <Upload size={12} />
                        Inspect .dcm File
                        <input type="file" accept=".dcm,application/dicom" onChange={handleFileUpload} className="hidden" />
                    </label>
                    <button
                        type="button"
                        onClick={handleTestFixture}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100"
                    >
                        Run Sample Part-10 Fixture
                    </button>
                </div>
            </div>

            {!result ? (
                <p className="text-xs text-slate-500">
                    Upload a real DICOM (.dcm) file to parse Part-10 tags (0008,0060 Modality, 0010,0010 PatientName, 0020,000D StudyInstanceUID) in-browser, or run the synthetic Part-10 test fixture. Full PACS/WADO-RS streaming is not attached in this prototype.
                </p>
            ) : result.validDicomPart10 ? (
                <div className="bg-white border border-emerald-200 rounded-lg p-3 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                        <CheckCircle2 size={14} />
                        Valid DICOM Part-10 Header ({result.parsedTagsCount} tags parsed, {result.fileSizeBytes} bytes)
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-1 text-slate-700 font-mono text-[11px]">
                        <div>File: {result.fileName}</div>
                        <div>Modality: {result.modality || 'N/A'}</div>
                        <div>PatientName: {result.patientName || 'N/A'}</div>
                        <div>PatientID: {result.patientId || 'N/A'}</div>
                        <div>StudyDate: {result.studyDate || 'N/A'}</div>
                        <div className="truncate">StudyUID: {result.studyInstanceUid || 'N/A'}</div>
                    </div>
                    {result.seriesDescription && (
                        <div className="text-[11px] text-slate-600 pt-1">
                            Series: {result.seriesDescription}
                        </div>
                    )}
                </div>
            ) : (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-700 flex items-start gap-2">
                    <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                    <div>
                        <div className="font-bold">Invalid DICOM Part-10 File ({result.fileName})</div>
                        <div>{result.error}</div>
                    </div>
                </div>
            )}
        </div>
    );
}
