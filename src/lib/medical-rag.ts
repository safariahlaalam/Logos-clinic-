// src/lib/medical-rag.ts

export type EvidenceTier =
  | 'guideline'
  | 'systematic_review'
  | 'rct'
  | 'abstract'
  | 'clinical_trial'
  | 'drug_label'
  | 'limited_evidence';

export interface MedicalCitation {
  id: string;
  title: string;
  source: 'PubMed' | 'ClinicalTrials.gov' | 'OpenFDA' | 'Iraqi Formulary';
  evidenceTier: EvidenceTier;
  year?: string;
  journal?: string;
  pmid?: string;
  doi?: string;
  nctId?: string;
  url: string;
  snippet: string;
  score: number;
}

export interface MedicalRagResult {
  queryUsed: string;
  citations: MedicalCitation[];
  evidenceSummaryNote: string;
  sourcesQueried: string[];
  degradedOffline: boolean;
}

const TIMEOUT_MS = 4500;

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = TIMEOUT_MS): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = TIMEOUT_MS): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function classifyPubMedTier(pubTypes: string[], title: string): EvidenceTier {
  const joined = `${pubTypes.join(' ')} ${title}`.toLowerCase();
  if (/(practice guideline|guideline|consensus)/.test(joined)) return 'guideline';
  if (/(systematic review|meta-analysis|cochrane)/.test(joined)) return 'systematic_review';
  if (/(randomized controlled trial|clinical trial)/.test(joined)) return 'rct';
  return 'abstract';
}

function scoreEvidence(tier: EvidenceTier, year?: string): number {
  const tierWeight: Record<EvidenceTier, number> = {
    guideline: 100,
    systematic_review: 90,
    rct: 82,
    drug_label: 78,
    abstract: 65,
    clinical_trial: 60,
    limited_evidence: 30,
  };
  const yr = Number(year || 2018);
  const recencyBonus = Math.max(0, Math.min(18, (yr - 2010) * 1.1));
  return Math.round(tierWeight[tier] + recencyBonus);
}

/**
 * Queries PubMed E-utilities (esearch + esummary + efetch abstract XML)
 * Free public NCBI endpoint; optional NCBI_API_KEY env increases rate limit.
 */
async function retrievePubMedEvidence(
  clinicalQuery: string,
  maxResults = 4
): Promise<MedicalCitation[]> {
  const apiKeyParam = process.env.NCBI_API_KEY
    ? `&api_key=${encodeURIComponent(process.env.NCBI_API_KEY)}`
    : '';
  const encodedQuery = encodeURIComponent(`${clinicalQuery} AND humans[MeSH Terms]`);

  const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&sort=relevance&retmax=${maxResults}&term=${encodedQuery}${apiKeyParam}`;
  const searchData = await fetchJsonWithTimeout<{
    esearchresult?: { idlist?: string[] };
  }>(searchUrl);

  const pmids = searchData?.esearchresult?.idlist || [];
  if (pmids.length === 0) return [];

  const idList = pmids.join(',');
  const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${idList}${apiKeyParam}`;
  const abstractUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=${idList}${apiKeyParam}`;

  const [summaryData, abstractXml] = await Promise.all([
    fetchJsonWithTimeout<{ result?: Record<string, Record<string, unknown>> }>(summaryUrl),
    fetchTextWithTimeout(abstractUrl),
  ]);

  const abstractsByPmid = new Map<string, string>();
  if (abstractXml) {
    const articles = abstractXml.split('<PubmedArticle>');
    for (const art of articles) {
      const pmidMatch = art.match(/<PMID[^>]*>(\d+)<\/PMID>/);
      if (!pmidMatch) continue;
      const absMatches = Array.from(art.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g));
      const cleanAbstract = absMatches
        .map((m) => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
        .join(' ')
        .slice(0, 480);
      if (cleanAbstract) abstractsByPmid.set(pmidMatch[1], cleanAbstract);
    }
  }

  const citations: MedicalCitation[] = [];
  for (const pmid of pmids) {
    const item = summaryData?.result?.[pmid];
    if (!item) continue;

    const title = String(item.title || 'PubMed Citation').replace(/\.$/, '');
    const journal = String(item.fulljournalname || item.source || '');
    const pubDate = String(item.pubdate || '');
    const yearMatch = pubDate.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : undefined;
    const pubTypes = Array.isArray(item.pubtype) ? item.pubtype.map(String) : [];

    const articleIds = Array.isArray(item.articleids)
      ? (item.articleids as Array<{ idtype?: string; value?: string }>)
      : [];
    const doiObj = articleIds.find((a) => a.idtype === 'doi');
    const tier = classifyPubMedTier(pubTypes, title);

    citations.push({
      id: `pmid-${pmid}`,
      title,
      source: 'PubMed',
      evidenceTier: tier,
      year,
      journal,
      pmid,
      doi: doiObj?.value,
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      snippet:
        abstractsByPmid.get(pmid) ||
        `PubMed abstract metadata (${journal}${year ? `, ${year}` : ''}).`,
      score: scoreEvidence(tier, year),
    });
  }

  return citations;
}

/**
 * Queries ClinicalTrials.gov v2 open REST API for active/completed clinical trials.
 */
async function retrieveClinicalTrials(
  clinicalQuery: string,
  maxResults = 2
): Promise<MedicalCitation[]> {
  const url = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(
    clinicalQuery
  )}&pageSize=${maxResults}&format=json`;

  const data = await fetchJsonWithTimeout<{
    studies?: Array<{
      protocolSection?: {
        identificationModule?: { nctId?: string; briefTitle?: string };
        statusModule?: { overallStatus?: string; startDateStruct?: { date?: string } };
        descriptionModule?: { briefSummary?: string };
      };
    }>;
  }>(url);

  const studies = data?.studies || [];
  return studies
    .map((st) => {
      const idMod = st.protocolSection?.identificationModule;
      const stMod = st.protocolSection?.statusModule;
      const descMod = st.protocolSection?.descriptionModule;
      const nctId = idMod?.nctId;
      if (!nctId) return null;

      const year = stMod?.startDateStruct?.date?.slice(0, 4);
      return {
        id: `nct-${nctId}`,
        title: idMod?.briefTitle || nctId,
        source: 'ClinicalTrials.gov' as const,
        evidenceTier: 'clinical_trial' as const,
        year,
        journal: `Status: ${stMod?.overallStatus || 'Registered'}`,
        nctId,
        url: `https://clinicaltrials.gov/study/${nctId}`,
        snippet: (descMod?.briefSummary || '').replace(/\s+/g, ' ').slice(0, 320),
        score: scoreEvidence('clinical_trial', year),
      };
    })
    .filter(Boolean) as MedicalCitation[];
}

/**
 * Queries OpenFDA drug label safety warnings when medication keywords are present.
 */
async function retrieveOpenFdaSafety(drugKeyword: string): Promise<MedicalCitation[]> {
  const clean = drugKeyword.replace(/[^a-zA-Z\s-]/g, '').trim();
  if (clean.length < 3) return [];

  const url = `https://api.fda.gov/drug/label.json?search=openfda.generic_name:${encodeURIComponent(
    `"${clean}"`
  )}&limit=1`;

  const data = await fetchJsonWithTimeout<{
    results?: Array<{
      openfda?: { generic_name?: string[]; brand_name?: string[] };
      warnings?: string[];
      contraindications?: string[];
      effective_time?: string;
    }>;
  }>(url, 3200);

  const first = data?.results?.[0];
  if (!first) return [];

  const name =
    first.openfda?.generic_name?.[0] || first.openfda?.brand_name?.[0] || clean;
  const snippet = (
    first.contraindications?.[0] ||
    first.warnings?.[0] ||
    'FDA structured product labeling retrieved.'
  )
    .replace(/\s+/g, ' ')
    .slice(0, 360);

  return [
    {
      id: `openfda-${clean.toLowerCase()}`,
      title: `FDA Drug Label Safety Summary: ${name}`,
      source: 'OpenFDA',
      evidenceTier: 'drug_label',
      year: first.effective_time?.slice(0, 4),
      journal: 'U.S. FDA / DailyMed',
      url: `https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=${encodeURIComponent(
        name
      )}`,
      snippet,
      score: scoreEvidence('drug_label', first.effective_time?.slice(0, 4)),
    },
  ];
}

/**
 * Hybrid Evidence Retrieval & Reranking Orchestrator.
 */
export async function runMedicalEvidenceRag(params: {
  searchQueryEn: string;
  drugKeywordEn?: string;
  includeTrials?: boolean;
}): Promise<MedicalRagResult> {
  const cleanQuery = params.searchQueryEn
    .replace(/[^\w\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);

  if (cleanQuery.length < 3) {
    return {
      queryUsed: cleanQuery,
      citations: [],
      evidenceSummaryNote:
        'Limited clinical query terms — no external database query executed.',
      sourcesQueried: [],
      degradedOffline: false,
    };
  }

  const sourcesQueried = ['PubMed E-utilities'];
  const tasks: Promise<MedicalCitation[]>[] = [retrievePubMedEvidence(cleanQuery, 4)];

  if (params.includeTrials) {
    sourcesQueried.push('ClinicalTrials.gov v2');
    tasks.push(retrieveClinicalTrials(cleanQuery, 2));
  }

  if (params.drugKeywordEn) {
    sourcesQueried.push('OpenFDA / DailyMed');
    tasks.push(retrieveOpenFdaSafety(params.drugKeywordEn));
  }

  const settled = await Promise.all(tasks);
  const merged = settled.flat().sort((a, b) => b.score - a.score).slice(0, 6);

  const degradedOffline = merged.length === 0;
  const hasGuideline = merged.some(
    (c) => c.evidenceTier === 'guideline' || c.evidenceTier === 'systematic_review'
  );

  const evidenceSummaryNote = degradedOffline
    ? 'No live PubMed/ClinicalTrials citations retrieved (offline or narrow query). Clinical reasoning reflects general medical knowledge and requires physician verification.'
    : hasGuideline
      ? `Retrieved ${merged.length} peer-reviewed sources including guideline/systematic-review evidence.`
      : `Retrieved ${merged.length} abstract/trial records (no full clinical practice guideline retrieved; verify full text before finalizing).`;

  return {
    queryUsed: cleanQuery,
    citations: merged,
    evidenceSummaryNote,
    sourcesQueried,
    degradedOffline,
  };
}
