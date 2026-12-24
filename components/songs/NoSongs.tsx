import { TamaBasket } from '@/components/journey/Tama';
import { EmptyView } from '@/components/StateView';

/** The songs' empty state (Reels, Library): Tama waiting, one line, the ways to a first song. */
export function NoSongs({ onAddAlbums, onAddSong }: { onAddAlbums?: () => void; onAddSong: () => void }) {
  const song = { label: 'Add a song', onPress: onAddSong };
  return (
    <EmptyView
      art={<TamaBasket pose="waiting" width={128} />}
      text="No songs yet"
      action={onAddAlbums ? { label: 'Add albums', onPress: onAddAlbums } : song}
      secondary={onAddAlbums ? song : undefined}
    />
  );
}
