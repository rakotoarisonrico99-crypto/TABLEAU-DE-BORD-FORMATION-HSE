import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  QrCode,
  Upload,
  Users,
} from 'lucide-react';
import JSZip from 'jszip';
import { CertificateVerifyCard } from './CertificateVerifyCard';
import * as XLSX from 'xlsx';
import { ModuleRecord, ParticipantEntry } from '../data/hse2026Data';
import { allSyllabusCourses } from '../utils/syllabusHelper';
import {
  CERTIFICATE_COLORS,
  CertificateParticipant,
  CertificateQrMode,
  buildCertificateDateInfo,
  buildCertificateQrPayload,
  generateCertificatePdf,
  generateCertificateQrDataUrl,
  isPrivatePreviewOrigin,
  resolveCertificateSyllabusData,
  resolveModuleCodeFromLabel,
  sanitizeFileNameSegment,
  splitParticipantDisplayName,
} from '../utils/certificatePdfExporter';
import { buildCombinedParticipants } from '../data/participantsDirectory';
import { expandFonctionAbbreviation } from '../utils/fonctionFormatter';

interface CertificatesViewProps {
  year: number;
  modules: ModuleRecord[];
  entries: ParticipantEntry[];
}

function normalizeExcelDateCell(val: unknown): string {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const yy = d.getUTCFullYear();
      return `${dd}/${mm}/${yy}`;
    }
  }
  return String(val).trim();
}

export const CertificatesView: React.FC<CertificatesViewProps> = ({
  year,
  modules,
  entries,
}) => {
  const initialModule = modules.find((m) => m.code === 'TH') ?? modules[0];
  const initialSyllabus = resolveCertificateSyllabusData(
    initialModule?.code ?? 'TH',
    initialModule?.module ?? 'Travail en hauteur',
  );

  const [selectedModuleCode, setSelectedModuleCode] = useState<string>(initialModule?.code ?? 'TH');
  const [selectedCourseTitle, setSelectedCourseTitle] = useState<string>(initialSyllabus.displayTitle);
  const [dureeText, setDureeText] = useState<string>(initialSyllabus.dureeText);
  const [dateDebut, setDateDebut] = useState<string>('15/10/2026');
  const [dateFin, setDateFin] = useState<string>('16/10/2026');
  const [lieuText, setLieuText] = useState<string>('Yas Madagascar');
  const [numeroPrefix, setNumeroPrefix] = useState<string>('');

  const [importedParticipants, setImportedParticipants] = useState<CertificateParticipant[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('ALL');
  const [onlyPresent, setOnlyPresent] = useState<boolean>(true);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [previewKey, setPreviewKey] = useState<string>('');
  const [previewPage, setPreviewPage] = useState<'both' | 1 | 2>('both');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);
  const [showQrPreviewModal, setShowQrPreviewModal] = useState<boolean>(false);

  const isPrivateHost = useMemo(() => isPrivatePreviewOrigin(), []);
  const [publicBaseUrl, setPublicBaseUrl] = useState<string>(() => {
    try {
      return window.localStorage.getItem('hse_cert_public_base_url_v1') || '';
    } catch {
      return '';
    }
  });
  const [qrMode, setQrMode] = useState<CertificateQrMode>(() => {
    try {
      const savedUrl = window.localStorage.getItem('hse_cert_public_base_url_v1') || '';
      return savedUrl.trim() || !isPrivatePreviewOrigin() ? 'url' : 'text';
    } catch {
      return isPrivatePreviewOrigin() ? 'text' : 'url';
    }
  });

  const appDirectoryParticipants = useMemo<CertificateParticipant[]>(() => {
    const combined = buildCombinedParticipants(year, entries);
    return combined.map((p) => ({
      matricule: p.matricule,
      nomPrenoms: p.nomPrenoms,
      fonction: p.fonction,
      dateFormation: p.dateDebut,
      dateFin: p.dateFin,
      lieuFormation: p.lieu,
      sessionId: p.idSession,
      moduleLabel: p.module,
      statutGlobal: p.statutGlobal,
    }));
  }, [year, entries]);

  const rawSourceParticipants = useMemo(
    () => (importedParticipants.length > 0 ? importedParticipants : appDirectoryParticipants),
    [importedParticipants, appDirectoryParticipants],
  );

  const presentFilteredParticipants = useMemo(() => {
    if (!onlyPresent) return rawSourceParticipants;
    return rawSourceParticipants.filter((p) => {
      const s = (p.statutGlobal || '').trim().toLowerCase();
      return s !== 'absent' && s !== 'absente';
    });
  }, [rawSourceParticipants, onlyPresent]);

  interface SessionSummary {
    sessionId: string;
    moduleLabel: string;
    moduleCode: string;
    dateDebut: string;
    dateFin: string;
    lieu: string;
    count: number;
  }

  const availableSessions = useMemo<SessionSummary[]>(() => {
    const map = new Map<string, SessionSummary>();
    presentFilteredParticipants.forEach((p) => {
      const sId = (p.sessionId || 'SESSION-UNIQUE').trim();
      const existing = map.get(sId);
      if (existing) {
        existing.count += 1;
        return;
      }
      const modLabel = p.moduleLabel || selectedCourseTitle;
      const modCode = resolveModuleCodeFromLabel(modLabel) || selectedModuleCode;
      map.set(sId, {
        sessionId: sId,
        moduleLabel: modLabel,
        moduleCode: modCode,
        dateDebut: p.dateFormation || dateDebut,
        dateFin: p.dateFin || p.dateFormation || dateFin,
        lieu: p.lieuFormation || lieuText,
        count: 1,
      });
    });
    return Array.from(map.values());
  }, [presentFilteredParticipants, selectedCourseTitle, selectedModuleCode, dateDebut, dateFin, lieuText]);

  const activeParticipantsList = useMemo(() => {
    if (selectedSessionId === 'ALL') return presentFilteredParticipants;
    return presentFilteredParticipants.filter(
      (p) => (p.sessionId || 'SESSION-UNIQUE').trim() === selectedSessionId,
    );
  }, [presentFilteredParticipants, selectedSessionId]);

  const syllabusData = useMemo(
    () => resolveCertificateSyllabusData(selectedModuleCode, selectedCourseTitle),
    [selectedModuleCode, selectedCourseTitle],
  );

  const getParticipantKey = (p: CertificateParticipant, idx: number): string =>
    `${p.sessionId || 'S'}-${p.matricule || 'M'}-${idx}-${p.nomPrenoms}`;

  const handleSessionChange = (nextSessionId: string) => {
    setSelectedSessionId(nextSessionId);
    if (nextSessionId === 'ALL') {
      setSelectedKeys(new Set());
      setPreviewKey('');
      return;
    }

    const sessionMeta = availableSessions.find((s) => s.sessionId === nextSessionId);
    if (sessionMeta) {
      const resolvedModCode = resolveModuleCodeFromLabel(sessionMeta.moduleLabel) || sessionMeta.moduleCode;
      const resolvedSyllabus = resolveCertificateSyllabusData(resolvedModCode, sessionMeta.moduleLabel);
      setSelectedModuleCode(resolvedModCode);
      setSelectedCourseTitle(resolvedSyllabus.displayTitle);
      setDureeText(resolvedSyllabus.dureeText);
      if (sessionMeta.dateDebut && sessionMeta.dateDebut !== '—') {
        setDateDebut(sessionMeta.dateDebut);
      }
      if (sessionMeta.dateFin && sessionMeta.dateFin !== '—') {
        setDateFin(sessionMeta.dateFin);
      }
      if (sessionMeta.lieu && sessionMeta.lieu !== '—') {
        setLieuText(sessionMeta.lieu);
      }
    }

    const filtered = presentFilteredParticipants.filter(
      (p) => (p.sessionId || 'SESSION-UNIQUE').trim() === nextSessionId,
    );
    const keys = filtered.map((p, idx) => getParticipantKey(p, idx));
    setSelectedKeys(new Set(keys));
    if (keys.length > 0) setPreviewKey(keys[0]);
  };

  const previewParticipant = useMemo<CertificateParticipant>(() => {
    if (activeParticipantsList.length === 0) {
      return {
        matricule: '218017',
        nomPrenoms: 'Todiarimanjaka RAKOTONJANAHARY',
        fonction: 'Technicien OM RAN',
      };
    }
    const foundIdx = activeParticipantsList.findIndex(
      (p, idx) => getParticipantKey(p, idx) === previewKey,
    );
    return foundIdx >= 0 ? activeParticipantsList[foundIdx] : activeParticipantsList[0];
  }, [activeParticipantsList, previewKey]);

  const handleModuleChange = (value: string) => {
    setSelectedModuleCode(value);
    const foundMod = modules.find((m) => m.code === value);
    const resolved = resolveCertificateSyllabusData(
      foundMod ? foundMod.code : undefined,
      foundMod ? foundMod.module : value,
    );
    setSelectedCourseTitle(resolved.displayTitle);
    setDureeText(resolved.dureeText);
    setImportNotice(null);
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'N°': '001',
        Session: 'S001',
        Module: 'Travail en hauteur',
        Matricule: '218017',
        'Nom et Prénoms': 'Todiarimanjaka RAKOTONJANAHARY',
        Fonction: 'Technicien OM RAN',
        'Date début': '15/10/2026',
        'Date fin': '16/10/2026',
        Lieu: 'Yas Madagascar',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Participants');
    XLSX.writeFile(wb, `Modele_Certificats_HSE_${year}.xlsx`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

        const parsed: CertificateParticipant[] = rawJson
          .map((row) => {
            const numero = String(
              row['N°'] ?? row['Numero'] ?? row['Numéro'] ?? row['N° Certificat'] ?? '',
            ).trim();
            const sessionIdRaw = String(
              row['Session'] ??
                row['ID Session'] ??
                row['Code Session'] ??
                row['idSession'] ??
                '',
            ).trim();
            const moduleLabelRaw = String(
              row['Module'] ?? row['Formation'] ?? row['Intitulé'] ?? row['Intitulé formation'] ?? '',
            ).trim();
            const statutRaw = String(
              row['Statut'] ?? row['Statut global'] ?? row['Présence'] ?? '',
            ).trim();
            const matricule = String(
              row['Matricule'] ?? row['matricule'] ?? row['MATRICULE'] ?? row['ID'] ?? '',
            ).trim();
            const fullNameDirect = String(
              row['Nom et Prénoms'] ??
                row['Nom & Prénoms'] ??
                row['Nom'] ??
                row['NOM'] ??
                row['nom'] ??
                row['Collaborateur'] ??
                row['Participant'] ??
                '',
            ).trim();
            const prenom = String(row['Prénom'] ?? row['Prénoms'] ?? row['Prenom'] ?? '').trim();
            const nomPrenoms =
              prenom && fullNameDirect && !fullNameDirect.includes(prenom)
                ? `${prenom} ${fullNameDirect}`
                : fullNameDirect || prenom;

            const rawFonction = String(
              row['Fonction'] ??
                row['FONCTION'] ??
                row['Poste'] ??
                row['Poste / Fonction'] ??
                row['poste'] ??
                '',
            ).trim();
            const fonction = expandFonctionAbbreviation(rawFonction);
            const dDebut = normalizeExcelDateCell(
              row['Date début'] ?? row['Date de début'] ?? row['Date'] ?? row['Date de formation'],
            );
            const dFin = normalizeExcelDateCell(row['Date fin'] ?? row['Date de fin']);
            const lieu = String(
              row['Lieu'] ?? row['Lieu de formation'] ?? row['Site'] ?? '',
            ).trim();

            const fallbackSession =
              sessionIdRaw ||
              (moduleLabelRaw || dDebut || lieu
                ? `${resolveModuleCodeFromLabel(moduleLabelRaw) || 'SESSION'}-${dDebut || 'Excel'}`
                : 'Session Excel');

            return {
              numeroCertificat: numero || undefined,
              matricule: matricule || undefined,
              nomPrenoms: nomPrenoms.trim(),
              fonction: fonction || undefined,
              dateFormation: dDebut || undefined,
              dateFin: dFin || undefined,
              lieuFormation: lieu || undefined,
              sessionId: fallbackSession,
              moduleLabel: moduleLabelRaw || undefined,
              statutGlobal: statutRaw || undefined,
            };
          })
          .filter((p) => Boolean(p.nomPrenoms));

        setImportedParticipants(parsed);
        setSelectedSessionId('ALL');
        const keys = parsed.map((p, idx) => getParticipantKey(p, idx));
        setSelectedKeys(new Set(keys));
        if (keys.length > 0) setPreviewKey(keys[0]);

        if (parsed[0]?.dateFormation) setDateDebut(parsed[0].dateFormation);
        if (parsed[0]?.dateFin) setDateFin(parsed[0].dateFin);
        if (parsed[0]?.lieuFormation) setLieuText(parsed[0].lieuFormation);
        if (parsed[0]?.moduleLabel) {
          const modCode = resolveModuleCodeFromLabel(parsed[0].moduleLabel);
          if (modCode) {
            const resolved = resolveCertificateSyllabusData(modCode, parsed[0].moduleLabel);
            setSelectedModuleCode(modCode);
            setSelectedCourseTitle(resolved.displayTitle);
            setDureeText(resolved.dureeText);
          }
        }

        setImportNotice(`Import Excel réussi : ${parsed.length} participant(s) chargé(s).`);
      } catch (err) {
        console.error('Erreur lecture Excel:', err);
        setImportNotice('Erreur lors de la lecture du fichier Excel. Vérifiez le format.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const toggleSelectAll = () => {
    if (selectedKeys.size === activeParticipantsList.length) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(
        new Set(activeParticipantsList.map((p, idx) => getParticipantKey(p, idx))),
      );
    }
  };

  const toggleSelectOne = (key: string) => {
    const next = new Set(selectedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelectedKeys(next);
  };

  const buildPdfOptionsForParticipant = (participant: CertificateParticipant, idx: number) => {
    const useFormOverride = selectedSessionId !== 'ALL';
    const pStart =
      !useFormOverride && participant.dateFormation && participant.dateFormation !== '—'
        ? participant.dateFormation
        : dateDebut;
    const pEnd =
      !useFormOverride && participant.dateFin && participant.dateFin !== '—'
        ? participant.dateFin
        : dateFin;
    const pLieu =
      !useFormOverride && participant.lieuFormation && participant.lieuFormation !== '—'
        ? participant.lieuFormation
        : lieuText;
    return {
      moduleCode: selectedModuleCode,
      moduleTitle: selectedCourseTitle,
      dureeText,
      dateDebut: pStart,
      dateFin: pEnd,
      lieuText: pLieu,
      numeroCertificat:
        participant.numeroCertificat ||
        (numeroPrefix.trim() ? `${numeroPrefix.trim()}-${String(idx + 1).padStart(3, '0')}` : ''),
      qrMode,
      publicBaseUrl,
    };
  };

  const downloadOneCertificate = async (participant: CertificateParticipant, idx: number) => {
    setIsGenerating(true);
    try {
      const doc = await generateCertificatePdf(
        participant,
        buildPdfOptionsForParticipant(participant, idx),
      );
      const safeName = (participant.nomPrenoms || 'Certificat').replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save(`Attestation_HSE_${safeName}.pdf`);
    } catch (err) {
      console.error('Erreur génération certificat PDF:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadSelectedCertificates = async () => {
    if (selectedKeys.size === 0) return;
    setIsGenerating(true);
    try {
      const targets = activeParticipantsList
        .map((p, idx) => ({ p, idx, key: getParticipantKey(p, idx) }))
        .filter((item) => selectedKeys.has(item.key));

      for (const item of targets) {
        const doc = await generateCertificatePdf(
          item.p,
          buildPdfOptionsForParticipant(item.p, item.idx),
        );
        const safeName = (item.p.nomPrenoms || 'Certificat').replace(/[^a-zA-Z0-9_-]/g, '_');
        doc.save(`Attestation_HSE_${safeName}.pdf`);
        await new Promise((r) => setTimeout(r, 200));
      }
    } catch (err) {
      console.error('Erreur génération certificats groupés:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadCertificatesZip = async () => {
    const targets = activeParticipantsList
      .map((p, idx) => ({ p, idx, key: getParticipantKey(p, idx) }))
      .filter((item) =>
        selectedKeys.size > 0
          ? selectedKeys.has(item.key)
          : selectedSessionId !== 'ALL',
      );

    if (targets.length === 0) return;

    setIsGenerating(true);
    setZipProgress({ current: 0, total: targets.length });
    try {
      const zip = new JSZip();
      const usedPaths = new Set<string>();

      for (let i = 0; i < targets.length; i += 1) {
        const item = targets[i];
        const p = item.p;

        const useSessionSpecificMeta =
          selectedSessionId === 'ALL' && Boolean(p.moduleLabel);
        const resolvedModCode = useSessionSpecificMeta
          ? resolveModuleCodeFromLabel(p.moduleLabel) || selectedModuleCode
          : selectedModuleCode;
        const resolvedSys = useSessionSpecificMeta
          ? resolveCertificateSyllabusData(resolvedModCode, p.moduleLabel)
          : syllabusData;

        const useFormOverride = selectedSessionId !== 'ALL';
        const opts = {
          moduleCode: resolvedModCode,
          moduleTitle: useSessionSpecificMeta ? resolvedSys.displayTitle : selectedCourseTitle,
          dureeText: useSessionSpecificMeta ? resolvedSys.dureeText : dureeText,
          dateDebut:
            !useFormOverride && p.dateFormation && p.dateFormation !== '—'
              ? p.dateFormation
              : dateDebut,
          dateFin:
            !useFormOverride && p.dateFin && p.dateFin !== '—'
              ? p.dateFin
              : dateFin,
          lieuText:
            !useFormOverride && p.lieuFormation && p.lieuFormation !== '—'
              ? p.lieuFormation
              : lieuText,
          numeroCertificat:
            p.numeroCertificat ||
            (numeroPrefix.trim()
              ? `${numeroPrefix.trim()}-${String(item.idx + 1).padStart(3, '0')}`
              : ''),
          qrMode,
          publicBaseUrl,
        };

        const doc = await generateCertificatePdf(p, opts);
        const pdfBuffer = doc.output('arraybuffer');

        const sessionCode = (p.sessionId || 'Session').trim();
        const folderLabel = sanitizeFileNameSegment(
          `${sessionCode}_${resolvedSys.displayTitle}_${(opts.dateDebut || '').replace(/\//g, '-')}`,
        );
        const baseFileName = sanitizeFileNameSegment(
          p.matricule && p.matricule !== '—'
            ? `${p.matricule}_${p.nomPrenoms}`
            : p.nomPrenoms,
        );

        let candidatePath = `${folderLabel}/${baseFileName}.pdf`;
        let dupCounter = 2;
        while (usedPaths.has(candidatePath)) {
          candidatePath = `${folderLabel}/${baseFileName}_${dupCounter}.pdf`;
          dupCounter += 1;
        }
        usedPaths.add(candidatePath);

        zip.file(candidatePath, pdfBuffer);
        setZipProgress({ current: i + 1, total: targets.length });
        await new Promise((r) => setTimeout(r, 0));
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const zipName =
        selectedSessionId !== 'ALL'
          ? `Certificats_${sanitizeFileNameSegment(selectedSessionId)}_${sanitizeFileNameSegment(selectedCourseTitle)}.zip`
          : `Certificats_HSE_${year}_Par_Session.zip`;

      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = zipName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Erreur génération archive ZIP par session:', err);
    } finally {
      setIsGenerating(false);
      setZipProgress(null);
    }
  };

  const previewIndex = Math.max(
    0,
    activeParticipantsList.findIndex((p, idx) => getParticipantKey(p, idx) === previewKey),
  );
  const previewOpts = buildPdfOptionsForParticipant(previewParticipant, previewIndex);
  const previewDateInfo = buildCertificateDateInfo(
    previewOpts.dateDebut,
    previewOpts.dateFin,
    previewOpts.lieuText,
    syllabusData.validityYears,
  );
  const previewNameLines = splitParticipantDisplayName(previewParticipant.nomPrenoms);
  const [previewQrUrl, setPreviewQrUrl] = useState<string>('');
  const previewQrPayload = useMemo(
    () =>
      buildCertificateQrPayload(
        previewParticipant,
        previewDateInfo.dateDelivrance,
        previewDateInfo.dateValidite,
        syllabusData.displayTitle,
        previewOpts.numeroCertificat,
        {
          mode: qrMode,
          publicBaseUrl,
        },
      ),
    [
      previewParticipant,
      previewDateInfo.dateDelivrance,
      previewDateInfo.dateValidite,
      syllabusData.displayTitle,
      previewOpts.numeroCertificat,
      qrMode,
      publicBaseUrl,
    ],
  );

  useEffect(() => {
    let active = true;
    generateCertificateQrDataUrl(previewQrPayload).then((url) => {
      if (active && url) setPreviewQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [previewQrPayload]);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#00367C] to-[#0B1F3A] rounded-xl p-5 sm:p-6 text-white shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFD100]/20 text-[#FFD100] text-xs font-semibold mb-2">
            <Award className="w-3.5 h-3.5" />
            Attestations de Formation HSE · Modèle Officiel QHSSES-FRM-021
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Générateur d’Attestations & Certificats PDF
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-2xl">
            Importez votre fichier Excel de participants ou sélectionnez depuis l’annuaire HSE. Chaque attestation PDF (2 pages A4 portrait) intègre automatiquement les objectifs et le programme du syllabus.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/25 font-medium text-xs rounded-lg transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#FFD100]" />
            <span>Modèle Excel</span>
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FFD100] hover:bg-[#e6bd00] text-[#00367C] font-bold text-xs rounded-lg shadow-sm cursor-pointer transition-colors">
            <Upload className="w-4 h-4" />
            <span>Importer Excel</span>
            <input type="file" accept=".xlsx, .xls, .csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </div>

      {importNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{importNotice}</span>
        </div>
      )}

      {/* Main Split: Config + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Parameters + Participants Table */}
        <div className="xl:col-span-6 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#00367C] flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Paramètres du module & syllabus
              </h2>
              <span className="text-[11px] font-medium text-slate-500">
                Validité : {syllabusData.validityYears} ans
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="cert-module-select" className="block text-xs font-medium text-slate-700 mb-1">
                  Module de formation
                </label>
                <select
                  id="cert-module-select"
                  value={selectedModuleCode}
                  onChange={(e) => handleModuleChange(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#00367C]"
                >
                  {modules.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.code} — {m.module}
                    </option>
                  ))}
                  {allSyllabusCourses.map((s) => (
                    <option key={s.Formation} value={s.Formation}>
                      Syllabus — {s.Formation}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cert-title-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Titre affiché sur l’attestation
                </label>
                <input
                  id="cert-title-input"
                  type="text"
                  value={selectedCourseTitle}
                  onChange={(e) => setSelectedCourseTitle(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#00367C]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="cert-date-start" className="block text-xs font-medium text-slate-700 mb-1">
                  Date début
                </label>
                <input
                  id="cert-date-start"
                  type="text"
                  value={dateDebut}
                  onChange={(e) => setDateDebut(e.target.value)}
                  placeholder="15/10/2026"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="cert-date-end" className="block text-xs font-medium text-slate-700 mb-1">
                  Date fin
                </label>
                <input
                  id="cert-date-end"
                  type="text"
                  value={dateFin}
                  onChange={(e) => setDateFin(e.target.value)}
                  placeholder="16/10/2026"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="cert-duration-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Durée (Annexe)
                </label>
                <input
                  id="cert-duration-input"
                  type="text"
                  value={dureeText}
                  onChange={(e) => setDureeText(e.target.value)}
                  placeholder="14 heures"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="cert-num-prefix" className="block text-xs font-medium text-slate-700 mb-1">
                  Préfixe N° (opt.)
                </label>
                <input
                  id="cert-num-prefix"
                  type="text"
                  value={numeroPrefix}
                  onChange={(e) => setNumeroPrefix(e.target.value)}
                  placeholder="Ex. YAS-2026"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cert-location-input" className="block text-xs font-medium text-slate-700 mb-1">
                Lieu / Entité (« au sein de ... »)
              </label>
              <input
                id="cert-location-input"
                type="text"
                value={lieuText}
                onChange={(e) => setLieuText(e.target.value)}
                placeholder="Yas Madagascar"
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </div>

            <div className="p-3 bg-[#F4F7FC] border border-[#D9E6F7] rounded-lg space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="cert-qr-mode" className="text-xs font-semibold text-[#00367C]">
                  Comportement au scan du QR code
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    id="cert-qr-mode"
                    value={qrMode}
                    onChange={(e) => setQrMode(e.target.value as CertificateQrMode)}
                    className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                  >
                    <option value="text">Texte direct (hors ligne · sans erreur 403)</option>
                    <option value="url">Page web YAS avec logo (/verify · après déploiement)</option>
                  </select>
                  {typeof window !== 'undefined' && (
                    <a
                      href={buildCertificateQrPayload(
                        previewParticipant,
                        previewDateInfo.dateDelivrance,
                        previewDateInfo.dateValidite,
                        syllabusData.displayTitle,
                        previewOpts.numeroCertificat,
                        { mode: 'url', publicBaseUrl: publicBaseUrl.trim() || window.location.origin },
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-white border border-[#BFDBFE] text-[#00367C] hover:bg-blue-50 transition-colors"
                      title="Ouvrir la vraie page /verify générée pour ce participant"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Tester /verify</span>
                    </a>
                  )}
                </div>
              </div>
              {qrMode === 'url' && (
                <div className="space-y-1.5">
                  {isPrivateHost && (
                    <div>
                      <label htmlFor="cert-public-url" className="block text-[11px] font-medium text-slate-700 mb-1">
                        URL publique de l’application déployée (Cloud Run / domaine)
                      </label>
                      <input
                        id="cert-public-url"
                        type="url"
                        value={publicBaseUrl}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPublicBaseUrl(val);
                          try {
                            window.localStorage.setItem('hse_cert_public_base_url_v1', val);
                          } catch {
                            // ignore
                          }
                        }}
                        placeholder="https://votre-app-publique.run.app"
                        className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                      />
                    </div>
                  )}
                  {isPrivateHost && !publicBaseUrl.trim() && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
                      L’adresse actuelle (<code className="font-mono">ais-dev</code>) est privée à votre session Google AI Studio et affiche une erreur <strong>403</strong> sur téléphone. Déployez l’application en accès public (ou collez son URL publique ci-dessus) pour que tout téléphone ouvre automatiquement la fiche YAS au scan.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              {/* Session selector for filtering & ZIP grouping */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="cert-session-select" className="text-xs font-semibold text-[#00367C]">
                    Filtrer &amp; classer par session de formation ({availableSessions.length} session{availableSessions.length > 1 ? 's' : ''})
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyPresent}
                      onChange={(e) => {
                        setOnlyPresent(e.target.checked);
                        setSelectedKeys(new Set());
                      }}
                      className="rounded border-slate-300 text-[#00367C]"
                    />
                    <span>Présents uniquement</span>
                  </label>
                </div>
                <select
                  id="cert-session-select"
                  value={selectedSessionId}
                  onChange={(e) => handleSessionChange(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#00367C]"
                >
                  <option value="ALL">
                    Toutes les sessions ({presentFilteredParticipants.length} participants · classés par dossier session en ZIP)
                  </option>
                  {availableSessions.map((s) => (
                    <option key={s.sessionId} value={s.sessionId}>
                      {s.sessionId} · {s.moduleLabel} · {s.dateDebut}
                      {s.lieu && s.lieu !== '—' ? ` · ${s.lieu}` : ''} ({s.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#00367C]" />
                  <span>
                    <strong>{selectedKeys.size}</strong> / {activeParticipantsList.length} sélectionné(s)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {importedParticipants.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setImportedParticipants([]);
                        setSelectedSessionId('ALL');
                        setSelectedKeys(new Set());
                        setImportNotice(null);
                      }}
                      className="px-2.5 py-2 text-xs text-slate-600 hover:text-rose-600 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      Réinitialiser
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={
                      isGenerating ||
                      (selectedKeys.size === 0 && selectedSessionId === 'ALL')
                    }
                    onClick={downloadCertificatesZip}
                    title="Télécharger les certificats classés par dossier de session dans un fichier .zip"
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#FFD100] hover:bg-[#e6bd00] disabled:opacity-45 text-[#00367C] font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <FolderArchive className="w-3.5 h-3.5" />
                    <span>
                      {zipProgress
                        ? `ZIP ${zipProgress.current}/${zipProgress.total}...`
                        : selectedSessionId !== 'ALL' && selectedKeys.size === 0
                          ? `Télécharger session ${selectedSessionId} (.zip)`
                          : 'Télécharger .ZIP (par session)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedKeys.size === 0 || isGenerating}
                    onClick={downloadSelectedCertificates}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#00367C] hover:bg-[#00285e] disabled:opacity-45 text-white font-semibold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#FFD100]" />
                    <span>
                      {isGenerating && !zipProgress
                        ? 'Génération...'
                        : `Télécharger ${selectedKeys.size} PDF`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Participants Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-[#F4F7FC] border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold text-[#00367C]">
                  Participants ({activeParticipantsList.length})
                  {selectedSessionId !== 'ALL' && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#00367C] text-[#FFD100] font-mono text-[10px]">
                      {selectedSessionId}
                    </span>
                  )}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Cliquez sur une ligne pour afficher son aperçu exact à droite
                </p>
              </div>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="px-2.5 py-1 text-[11px] font-semibold text-[#00367C] bg-white hover:bg-blue-50 border border-[#BFDBFE] rounded-md transition-colors cursor-pointer"
              >
                {selectedKeys.size === activeParticipantsList.length && activeParticipantsList.length > 0
                  ? 'Tout décocher'
                  : 'Tout cocher'}
              </button>
            </div>

            {activeParticipantsList.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                Aucun participant disponible. Importez un fichier Excel pour commencer.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[430px] overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 text-left w-8">
                        <input
                          type="checkbox"
                          checked={
                            selectedKeys.size === activeParticipantsList.length &&
                            activeParticipantsList.length > 0
                          }
                          onChange={toggleSelectAll}
                          className="rounded border-slate-300 text-[#00367C]"
                        />
                      </th>
                      <th className="py-2 px-2 text-left font-medium">Session</th>
                      <th className="py-2 px-2 text-left font-medium">Matricule</th>
                      <th className="py-2 px-2 text-left font-medium">Nom & Prénoms</th>
                      <th className="py-2 px-2 text-left font-medium">Fonction</th>
                      <th className="py-2 px-3 text-right font-medium">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeParticipantsList.map((p, idx) => {
                      const key = getParticipantKey(p, idx);
                      const isChecked = selectedKeys.has(key);
                      const isPreviewed =
                        previewParticipant.nomPrenoms === p.nomPrenoms &&
                        previewParticipant.matricule === p.matricule &&
                        previewParticipant.sessionId === p.sessionId;
                      return (
                        <tr
                          key={key}
                          onClick={() => setPreviewKey(key)}
                          className={`cursor-pointer transition-colors ${
                            isPreviewed ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td
                            className="py-2 px-3"
                            onClick={(ev) => {
                              ev.stopPropagation();
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOne(key)}
                              className="rounded border-slate-300 text-[#00367C]"
                            />
                          </td>
                          <td className="py-2 px-2 font-mono text-[10px] text-[#00367C] font-semibold whitespace-nowrap">
                            {p.sessionId || '—'}
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] text-slate-600">
                            {p.matricule || '—'}
                          </td>
                          <td className="py-2 px-2 font-semibold text-[#00367C]">
                            {p.nomPrenoms}
                          </td>
                          <td className="py-2 px-2 text-slate-600 text-[11px]">
                            {p.fonction || 'Collaborateur'}
                          </td>
                          <td
                            className="py-2 px-3 text-right"
                            onClick={(ev) => {
                              ev.stopPropagation();
                            }}
                          >
                            <button
                              type="button"
                              disabled={isGenerating}
                              onClick={() => downloadOneCertificate(p, idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#00367C] bg-white hover:bg-blue-50 border border-[#BFDBFE] rounded-md transition-colors cursor-pointer"
                            >
                              <Download className="w-3 h-3 text-[#FFD100]" />
                              <span>PDF</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Exact Live Visual Preview (Page 1 & Page 2) */}
        <div className="xl:col-span-6 space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-[#00367C]">
              <Eye className="w-4 h-4" />
              <span>Aperçu exact du certificat</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowQrPreviewModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#FFD100] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#00367C] transition-colors cursor-pointer"
                title="Voir le rendu affiché lors du scan du QR code"
              >
                <QrCode className="w-3.5 h-3.5 text-[#00367C]" />
                <span>Aperçu scan QR</span>
              </button>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewPage('both')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    previewPage === 'both'
                      ? 'bg-[#00367C] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Les 2 pages
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPage(1)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    previewPage === 1
                      ? 'bg-[#00367C] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Page 1 · Attestation
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPage(2)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    previewPage === 2
                      ? 'bg-[#00367C] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Page 2 · Annexe
                </button>
              </div>
            </div>
          </div>

          {/* Exact A4 Portrait Preview Canvas */}
          <div className="bg-slate-200/70 p-3 sm:p-5 rounded-xl border border-slate-300 flex flex-col items-center gap-5">
            {(previewPage === 'both' || previewPage === 1) && (
              <div
                className="relative bg-white shadow-lg w-full max-w-[560px] aspect-[210/297] overflow-hidden select-none"
                style={{
                  color: CERTIFICATE_COLORS.navyHex,
                  containerType: 'inline-size',
                  fontFamily: 'Helvetica, Arial, sans-serif',
                }}
              >
                {/* Top-Left Yellow L-bar (PDF: x=5.5..78, y=4..76.5) */}
                <div
                  className="absolute pointer-events-none"
                  style={{
                    top: '1.35%',
                    left: '2.62%',
                    width: '34.52%',
                    height: '24.41%',
                    borderTop: `0.74cqw solid ${CERTIFICATE_COLORS.yellowHex}`,
                    borderLeft: `0.74cqw solid ${CERTIFICATE_COLORS.yellowHex}`,
                  }}
                />
                {/* Bottom-Right Yellow L-bar (PDF: x=132..204.5, y=218..291) */}
                <div
                  className="absolute pointer-events-none"
                  style={{
                    bottom: '2.02%',
                    right: '2.62%',
                    width: '34.52%',
                    height: '24.58%',
                    borderBottom: `0.74cqw solid ${CERTIFICATE_COLORS.yellowHex}`,
                    borderRight: `0.74cqw solid ${CERTIFICATE_COLORS.yellowHex}`,
                  }}
                />

                {/* Top-right N°: (PDF: x=W-22, y=14, 10pt) */}
                <div
                  className="absolute text-right font-normal leading-none"
                  style={{
                    top: '3.70%',
                    right: '10.48%',
                    fontSize: '1.68cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  {previewOpts.numeroCertificat ? `N°: ${previewOpts.numeroCertificat}` : 'N°:'}
                </div>

                {/* YAS Logo top center (PDF: w=24.5mm, y=13.5mm) */}
                <img
                  src="/assets/aistudio/image_e9907d29.png"
                  alt="Logo Yas"
                  className="absolute left-1/2 -translate-x-1/2 object-contain"
                  style={{
                    top: '4.55%',
                    width: '11.67%',
                    height: 'auto',
                  }}
                />

                {/* Title: ATTESTATION DE FORMATION (PDF: y=52mm, 22pt bold italic) */}
                <div
                  className="absolute left-0 right-0 text-center font-bold italic leading-none"
                  style={{
                    top: '15.32%',
                    fontSize: '3.70cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  ATTESTATION DE FORMATION
                </div>

                {/* attribuée à (PDF: y=69mm, 10pt bold) */}
                <div
                  className="absolute left-0 right-0 text-center font-bold leading-none"
                  style={{
                    top: '22.15%',
                    fontSize: '1.68cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  attribuée à
                </div>

                {/* Participant Name (PDF: nameStartY=91/96, 20pt bold italic, lineStep=9.5mm) */}
                <div
                  className="absolute text-center font-bold italic"
                  style={{
                    top: previewNameLines.length > 1 ? '28.55%' : '30.25%',
                    left: '18.81%',
                    width: '62.38%',
                    fontSize: '3.36cqw',
                    lineHeight: '1.35',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  {previewNameLines.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>

                {/* Participant Name Underline (PDF: x=39.5..170.5, y=104.5 or 100) */}
                <div
                  className="absolute"
                  style={{
                    top: previewNameLines.length > 1 ? '35.19%' : '33.67%',
                    left: '18.81%',
                    width: '62.38%',
                    height: '0.22cqw',
                    backgroundColor: CERTIFICATE_COLORS.navyHex,
                  }}
                />

                {/* Fonction (PDF: y=125mm, 10.5pt bold) */}
                <div
                  className="absolute left-0 right-0 px-[10%] text-center font-bold leading-none"
                  style={{
                    top: '40.90%',
                    fontSize: '1.76cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  Fonction : {previewParticipant.fonction || 'Collaborateur Yas Madagascar'}
                </div>

                {/* Participation + Module + Date & Location block (PDF: y=158mm onward) */}
                <div
                  className="absolute left-0 right-0 flex flex-col items-center text-center"
                  style={{
                    top: '52.10%',
                    paddingLeft: '8.57%',
                    paddingRight: '8.57%',
                  }}
                >
                  <div
                    className="font-bold leading-none"
                    style={{
                      fontSize: '1.60cqw',
                      color: CERTIFICATE_COLORS.navyHex,
                    }}
                  >
                    pour sa participation réussie à la session de formation
                  </div>

                  <div
                    className="font-bold italic uppercase"
                    style={{
                      marginTop: '3.40cqw',
                      fontSize: '3.11cqw',
                      lineHeight: '1.22',
                      color: CERTIFICATE_COLORS.lightBlueHex,
                    }}
                  >
                    {syllabusData.displayTitle}
                  </div>

                  <div
                    className="font-bold leading-none"
                    style={{
                      marginTop: '3.30cqw',
                      fontSize: '1.60cqw',
                      color: CERTIFICATE_COLORS.navyHex,
                    }}
                  >
                    {previewDateInfo.sentence}
                  </div>
                </div>

                {/* Signatures Section (PDF: sigLineY=229mm => 77.10%, both lines strictly aligned) */}
                {/* Left Signature: Natacha AZARHOUSSEN (PDF: centerX=63mm => 30%, line x=29..97mm) */}
                <img
                  src="/assets/aistudio/sig_natacha.png"
                  alt="Signature Natacha Azarhoussen"
                  className="absolute -translate-x-1/2 object-contain pointer-events-none"
                  style={{
                    left: '30.00%',
                    bottom: '23.57%',
                    width: '29.52%',
                    height: 'auto',
                  }}
                />
                <div
                  className="absolute"
                  style={{
                    top: '77.10%',
                    left: '13.81%',
                    width: '32.38%',
                    height: '0.20cqw',
                    backgroundColor: CERTIFICATE_COLORS.navyHex,
                  }}
                />
                <div
                  className="absolute -translate-x-1/2 text-center font-bold italic whitespace-nowrap leading-none"
                  style={{
                    left: '30.00%',
                    top: '78.10%',
                    fontSize: '1.68cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  Natacha AZARHOUSSEN
                </div>
                <div
                  className="absolute -translate-x-1/2 text-center italic whitespace-nowrap leading-none"
                  style={{
                    left: '30.00%',
                    top: '79.95%',
                    fontSize: '1.51cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  Directeur QHSSES
                </div>

                {/* Right Signature: Rico RAKOTOARISON (PDF: centerX=147mm => 70%, line x=113..181mm) */}
                <img
                  src="/assets/aistudio/sig_rico.png"
                  alt="Signature Rico Rakotoarison"
                  className="absolute -translate-x-1/2 object-contain pointer-events-none"
                  style={{
                    left: '70.00%',
                    bottom: '23.57%',
                    width: '25.71%',
                    height: 'auto',
                  }}
                />
                <div
                  className="absolute"
                  style={{
                    top: '77.10%',
                    left: '53.81%',
                    width: '32.38%',
                    height: '0.20cqw',
                    backgroundColor: CERTIFICATE_COLORS.navyHex,
                  }}
                />
                <div
                  className="absolute -translate-x-1/2 text-center font-bold italic whitespace-nowrap leading-none"
                  style={{
                    left: '70.00%',
                    top: '78.10%',
                    fontSize: '1.68cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  Rico RAKOTOARISON
                </div>
                <div
                  className="absolute -translate-x-1/2 text-center italic whitespace-nowrap leading-none"
                  style={{
                    left: '70.00%',
                    top: '79.95%',
                    fontSize: '1.51cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  Formateur interne HSE
                </div>

                {/* Issuance & Validity Footer (PDF: y=259.5mm 8pt & y=264mm 7.2pt — zero overlap with bottom-right QR) */}
                <div
                  className="absolute left-0 right-0 text-center font-normal whitespace-nowrap leading-none"
                  style={{
                    top: '86.65%',
                    fontSize: '1.34cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  Date de délivrance : le {previewDateInfo.dateDelivrance} &nbsp;&nbsp;-&nbsp;&nbsp; Date de validité* :{' '}
                  {previewDateInfo.dateValidite}
                </div>
                <div
                  className="absolute left-0 right-0 text-center italic whitespace-nowrap leading-none"
                  style={{
                    top: '88.35%',
                    fontSize: '1.21cqw',
                    color: CERTIFICATE_COLORS.navyHex,
                  }}
                >
                  *Sous réserve du maintien des compétences et des recyclages prévus par Yas Madagascar
                </div>

                {/* Enlarged QR Code in bottom-right corner right next to the yellow L-bar (PDF: 30x30mm at bottom=9.5mm, right=9.0mm) */}
                {previewQrUrl && (
                  <button
                    type="button"
                    onClick={() => setShowQrPreviewModal(true)}
                    title="Cliquer pour voir l’aperçu du scan QR Yas"
                    className="absolute cursor-pointer transition-transform hover:scale-105"
                    style={{
                      bottom: '3.20%',
                      right: '4.29%',
                      width: '14.29%',
                    }}
                  >
                    <img
                      src={previewQrUrl}
                      alt="QR Code certificat Yas"
                      className="w-full h-auto object-contain"
                    />
                  </button>
                )}
              </div>
            )}

            {(previewPage === 'both' || previewPage === 2) && (
              /* Page 2: ANNEXE À L'ATTESTATION */
              <div
                className="relative bg-white shadow-lg w-full max-w-[560px] aspect-[210/297] overflow-hidden select-none px-[6%] py-[6%] flex flex-col justify-between"
                style={{ color: CERTIFICATE_COLORS.navyHex, containerType: 'inline-size' }}
              >
                <div>
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4">
                    <h2
                      className="font-bold italic tracking-wide pt-2"
                      style={{ fontSize: '3.9cqw' }}
                    >
                      ANNEXE À L’ATTESTATION
                    </h2>
                    <img
                      src="/assets/aistudio/image_e9907d29.png"
                      alt="Logo Yas"
                      className="object-contain shrink-0"
                      style={{ width: '11.4%', height: 'auto' }}
                    />
                  </div>

                  {/* Formation & Durée */}
                  <div
                    className="mt-4 pb-1 flex items-center justify-between gap-2 font-bold"
                    style={{
                      borderBottom: `1.5px solid ${CERTIFICATE_COLORS.navyHex}`,
                      fontSize: '1.95cqw',
                    }}
                  >
                    <span>Formation : {syllabusData.displayTitle}</span>
                    <span className="shrink-0">Durée : {dureeText}</span>
                  </div>

                  {/* Section 1: OBJECTIF DE LA FORMATION */}
                  <div className="mt-5 flex items-start gap-2.5">
                    <svg className="w-[4.8cqw] h-[4.8cqw] shrink-0 -mt-0.5" viewBox="0 0 32 32" fill="none">
                      <circle cx="15" cy="16" r="11" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.4" />
                      <circle cx="15" cy="16" r="7" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.4" />
                      <circle cx="15" cy="16" r="3" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.4" />
                      <path d="M16 15L27 4M23 4H27V8" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.5" />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3
                        className="font-bold italic"
                        style={{ fontSize: '2.55cqw' }}
                      >
                        OBJECTIF DE LA FORMATION
                      </h3>
                      <p
                        className="font-bold mt-1.5"
                        style={{ fontSize: '1.72cqw' }}
                      >
                        À l’issue de cette formation, le participant est capable de :
                      </p>
                      <ul
                        className="mt-1 space-y-1 pl-1.5"
                        style={{ fontSize: '1.46cqw' }}
                      >
                        {syllabusData.objectives.map((pt, i) => (
                          <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                            <span>•</span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Section 2: CONTENU / PROGRAMME */}
                  <div className="mt-5 flex items-start gap-2.5">
                    <svg className="w-[4.8cqw] h-[4.8cqw] shrink-0 -mt-0.5" viewBox="0 0 32 32" fill="none">
                      <circle cx="16" cy="16" r="11" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.4" />
                      <rect x="10.5" y="10" width="8.5" height="12" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.3" />
                      <path d="M12.5 13.5H17M12.5 16H16M12.5 18.5H15.5M17.5 17.5L21.5 13.5" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.2" strokeLinecap="round" />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3
                        className="font-bold italic"
                        style={{ fontSize: '2.55cqw' }}
                      >
                        CONTENU / PROGRAMME
                      </h3>
                      <div
                        className="mt-2 grid grid-cols-2 gap-3 pl-1.5"
                        style={{ fontSize: '1.42cqw' }}
                      >
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.programLeft.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.programRight.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Section 3: VALIDATION DES ACQUIS */}
                  <div className="mt-5 flex items-start gap-2.5">
                    <svg className="w-[4.8cqw] h-[4.8cqw] shrink-0 -mt-0.5" viewBox="0 0 32 32" fill="none">
                      <circle cx="16" cy="16" r="11" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.4" />
                      <path
                        d="M11 16.5L14.5 20L21.5 12"
                        stroke={CERTIFICATE_COLORS.yellowHex}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3
                        className="font-bold italic"
                        style={{ fontSize: '2.55cqw' }}
                      >
                        VALIDATION DES ACQUIS
                      </h3>
                      <div
                        className="mt-2 grid grid-cols-2 gap-3 items-center pl-1.5"
                        style={{ fontSize: '1.42cqw' }}
                      >
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.validationItems.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="flex items-center gap-2 font-bold whitespace-nowrap" style={{ fontSize: '1.7cqw' }}>
                          <svg className="w-[3.4cqw] h-[3.4cqw] shrink-0" viewBox="0 0 24 24" fill="none">
                            <circle cx="12" cy="12" r="9.5" stroke={CERTIFICATE_COLORS.badgeSlateHex} strokeWidth="1.5" />
                            <path
                              d="M8 12.5L10.8 15.2L16.2 9.5"
                              stroke={CERTIFICATE_COLORS.badgeSlateHex}
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <span>Compétence validée</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 4: MÉTHODES PÉDAGOGIQUES */}
                  <div className="mt-5 flex items-start gap-2.5">
                    <svg className="w-[4.8cqw] h-[4.8cqw] shrink-0 -mt-0.5" viewBox="0 0 32 32" fill="none">
                      <circle cx="16" cy="16" r="11" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.4" />
                      <circle cx="13" cy="13.5" r="2.2" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.2" />
                      <circle cx="19" cy="14" r="1.9" stroke={CERTIFICATE_COLORS.yellowHex} strokeWidth="1.2" />
                      <path
                        d="M9.5 21C9.5 18.8 11 17.5 13 17.5C15 17.5 16.5 18.8 16.5 21M16.5 21C16.5 19.2 17.7 18 19.3 18C20.9 18 22 19.2 22 21"
                        stroke={CERTIFICATE_COLORS.yellowHex}
                        strokeWidth="1.2"
                      />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3
                        className="font-bold italic"
                        style={{ fontSize: '2.55cqw' }}
                      >
                        MÉTHODES PÉDAGOGIQUES
                      </h3>
                      <div
                        className="mt-2 grid grid-cols-2 gap-3 pl-1.5"
                        style={{ fontSize: '1.42cqw' }}
                      >
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.methodsLeft.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.methodsRight.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Page 2 */}
                <div
                  className="text-center"
                  style={{ fontSize: '1.55cqw' }}
                >
                  Référence documentaire : QHSSES-FRM-021 - Version 1.0 - Juin 2026
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: YAS-branded QR Code Scan Verification Preview */}
      {showQrPreviewModal && (
        <div
          className="fixed inset-0 z-50 bg-[#00367C]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowQrPreviewModal(false)}
        >
          <CertificateVerifyCard
            nomPrenoms={previewParticipant.nomPrenoms}
            matricule={previewParticipant.matricule}
            formation={syllabusData.displayTitle}
            dateDelivrance={previewDateInfo.dateDelivrance}
            dateExpiration={previewDateInfo.dateValidite}
            numeroCertificat={previewOpts.numeroCertificat}
            onClose={() => setShowQrPreviewModal(false)}
          />
        </div>
      )}
    </div>
  );
};
