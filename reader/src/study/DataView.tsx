import { useRef, useState } from 'react';

import { downloadBackup, mergeBackupFile, type MergeFileResult } from '../data/backupFiles';
import { useBackupFolder } from '../data/backupFolder';
import { InfoButton } from '../ui/InfoButton';
import { BackupFolderSection } from './BackupFolderSection';
import { useDataStore } from './dataStore';
import { LinkSection } from './LinkSection';
import { pcFileJustLoaded, PcFileSection } from './PcFileSection';
import { Sections, useSectionPlace } from './SectionNav';
import { UnreadLinesSection } from './UnreadLinesSection';
import { PageHeader } from '../ui/PageHeader';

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
  const [section, setSection] = useSectionPlace('data', () => (pcFileJustLoaded() ? 'pc' : undefined));
  // The folder's trouble shows in the list, so it is not missed behind another section.
  const folder = useBackupFolder((s) => s.state.kind);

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
    <div className="view reading">
      <PageHeader title="Data" />

      <Sections
        label="Data sections"
        current={section}
        onChange={setSection}
        groups={[
          {
            sections: [
              {
                id: 'kanjiapp',
                label: 'KanjiApp',
                content: (
                  <div className="data-stack">
                    <LinkSection />

                    <section className="data-action">
                      <div className="settings-heading">
                        <h2 className="section-title">From KanjiApp</h2>
                        <InfoButton label="From KanjiApp">
                          Export a backup on the phone (Settings → Backup → Export), then merge it here. Reviews from both sides are kept; for everything else the newer change wins. A safety copy is saved first and nothing is replaced.
                        </InfoButton>
                      </div>
                      <input
                        ref={picker}
                        type="file"
                        accept="application/json,.json"
                        hidden
                        onChange={(e) => void merge(e.target.files?.[0])}
                      />
                      <div>
                        <button className="button" disabled={status.kind === 'working'} onClick={() => picker.current?.click()}>
                          Merge a backup file…
                        </button>
                      </div>
                      {status.kind === 'working' && <p className="muted">Merging…</p>}
                      {status.kind === 'merged' && (
                        <p>
                          Merged: {status.result.reviewsAdded} new reviews. Now {status.result.kanji} kanji started,{' '}
                          {status.result.cards} flashcards, {status.result.lists} lists, {status.result.myWords} in My words.
                        </p>
                      )}
                      {status.kind === 'error' && <p className="error">{status.message}</p>}
                    </section>

                    <section className="data-action">
                      <div className="settings-heading">
                        <h2 className="section-title">To KanjiApp</h2>
                        <InfoButton label="To KanjiApp">
                          Merge the file on the phone with Settings → Backup → Merge a backup file, or keep it as a backup.
                        </InfoButton>
                      </div>
                      <div>
                        <button className="button outline" onClick={() => void downloadBackup()}>
                          Download a backup
                        </button>
                      </div>
                    </section>
                  </div>
                ),
              },
              { id: 'pc', label: 'PC file', content: <PcFileSection /> },
              {
                id: 'folder',
                label: 'Backup folder',
                attention: folder === 'allow' ? 'Needs a click' : folder === 'problem' ? 'Not saved' : undefined,
                content: <BackupFolderSection />,
              },
              { id: 'unread', label: 'Unread lines', content: <UnreadLinesSection /> },
              {
                id: 'sources',
                label: 'Sources',
                content: (
                  <section className="data-action">
                    <h2 className="section-title">Sources</h2>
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
                ),
              },
            ],
          },
        ]}
      />
    </div>
  );
}
