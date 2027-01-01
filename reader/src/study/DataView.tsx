import { useRef, useState } from 'react';

import { downloadBackup, mergeBackupFile, type MergeFileResult } from '../data/backupFiles';
import { InfoButton } from '../ui/InfoButton';
import { BackupFolderSection } from './BackupFolderSection';
import { useBackupFolder } from '../data/backupFolder';
import { useDataStore } from './dataStore';
import { LinkSection } from './LinkSection';
import { PcFileSection, pcFileJustLoaded } from './PcFileSection';
import { SectionIndex } from './SectionedPage';
import { UnreadLinesSection } from './UnreadLinesSection';
import { PageHeader } from '../ui/PageHeader';

type Part = 'phone' | 'pc' | 'folder' | 'unread' | 'sources';

/** The section last shown, for as long as Study is open. */
let lastPart: Part = 'phone';

type Status = { kind: 'idle' } | { kind: 'working' } | { kind: 'merged'; result: MergeFileResult } | { kind: 'error'; message: string };

/**
 * The learner's data on the PC: merge a KanjiApp backup file in (never a replace, docs/pc-reader.md D7) and
 * download a backup for the phone, which merges it with Settings → Backup → Merge a backup file. Then what only this PC
 * keeps (the PC file) and the folder that gets a copy of both every day.
 */
export function DataView() {
  const picker = useRef<HTMLInputElement>(null);
  const changed = useDataStore((s) => s.changed);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  // A loaded PC file reloads the page: its line is in that section.
  const [part, setPart] = useState<Part>(() => (pcFileJustLoaded() ? 'pc' : lastPart));
  const folder = useBackupFolder((s) => s.state.kind);
  const pick = (next: Part) => {
    lastPart = next;
    setPart(next);
  };

  const merge = async (file: File | undefined) => {
    if (!file) return;
    setStatus({ kind: 'working' });
    try {
      const result = await mergeBackupFile(file);
      setStatus({ kind: 'merged', result });
      changed();
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    } finally {
      if (picker.current) picker.current.value = '';
    }
  };

  return (
    <div className="view data">
      <PageHeader title="Data" />
      <div className="sectioned">
        <SectionIndex
          label="Data sections"
          current={part}
          onPick={pick}
          groups={[
            {
              items: [
                { id: 'phone', label: 'Phone' },
                { id: 'pc', label: 'PC file' },
                { id: 'folder', label: 'Backup folder', attention: folder === 'allow' || folder === 'problem' },
                { id: 'unread', label: 'Unread lines' },
                { id: 'sources', label: 'Sources' },
              ],
            },
          ]}
        />
        <div className="sections">
          <div className="data-part" hidden={part !== 'phone'}>
            <header className="section-head">
              <h2>Phone</h2>
            </header>

            <LinkSection />

            <section className="data-action">
              <div className="settings-heading">
                <h3 className="section-title">From KanjiApp</h3>
                <InfoButton label="From KanjiApp">
                  Export a backup on the phone (Settings → Backup → Export), then merge it here. Reviews from both sides are kept; for everything else the newer change wins. A safety copy is saved first and nothing is replaced.
                </InfoButton>
              </div>
              <p className="muted">Adds a phone backup to this PC. Nothing is replaced.</p>
              <input
                ref={picker}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => void merge(e.target.files?.[0])}
              />
              <div className="data-buttons">
                <button className="button" disabled={status.kind === 'working'} onClick={() => picker.current?.click()}>
                  Merge a backup file…
                </button>
              </div>
              {status.kind === 'working' && <p className="muted">Merging…</p>}
              {status.kind === 'merged' && (
                <p role="status">
                  Merged: {status.result.reviewsAdded} new reviews. Now {status.result.kanji} kanji started,{' '}
                  {status.result.cards} flashcards, {status.result.lists} lists, {status.result.myWords} in My words.
                </p>
              )}
              {status.kind === 'error' && <p className="error">{status.message}</p>}
            </section>

            <section className="data-action">
              <div className="settings-heading">
                <h3 className="section-title">To KanjiApp</h3>
                <InfoButton label="To KanjiApp">
                  Merge the file on the phone with Settings → Backup → Merge a backup file, or keep it as a backup.
                </InfoButton>
              </div>
              <p className="muted">A backup file the phone can merge.</p>
              <div className="data-buttons">
                <button className="button outline" onClick={() => void downloadBackup()}>
                  Download a backup
                </button>
              </div>
            </section>
          </div>

          <div className="data-part" hidden={part !== 'pc'}>
            <PcFileSection />
          </div>

          <div className="data-part" hidden={part !== 'folder'}>
            <BackupFolderSection />
          </div>

          <div className="data-part" hidden={part !== 'unread'}>
            <UnreadLinesSection />
          </div>

          <section className="data-part" hidden={part !== 'sources'}>
            <header className="section-head">
              <h2>Sources</h2>
            </header>
        <p className="muted attribution">
          KANJIDIC2, JMdict and JMnedict © EDRDG (CC BY-SA 4.0). KanjiVG © Ulrich Apel (CC BY-SA 3.0). JmdictFurigana ©
          Doublevil (CC BY-SA 4.0). Example sentences from Tatoeba (tatoeba.org), CC BY 2.0 FR; word counts from the Tanaka Corpus. JLPT levels from
          kanji-data (MIT); word JLPT levels from Jonathan Waller’s JLPT Resources (tanos.co.uk, CC BY). Pitch accent from Kanjium © mifunetoshiro (CC BY-SA 4.0). Radical names from the Unicode
          Character Database (Unicode License v3). Synonyms and antonyms from the Japanese WordNet (© NICT, WordNet
          license) with English definitions from CILI (CC BY 4.0). The second opinion on words uses UniDic © NINJAL
          (BSD licence), and the sentence structure was learned from UD Japanese-GSD (CC BY-SA 4.0). Grammar notes checked
          against Irodori: Japanese for Life in Japan (The Japan Foundation) and Minna no Nihongo, written in our own words.
        </p>
          </section>
        </div>
      </div>
    </div>
  );
}
