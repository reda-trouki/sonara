import { router } from 'expo-router';
import { ListMusic } from 'lucide-react-native';
import { useCallback } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { QueueRow } from '@/components/player/QueueRow';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { TransitionFlatList } from '@/components/ui/TransitionList';
import { SheetContainer, useSheetBottomInset } from '@/components/ui/SheetContainer';
import { Text } from '@/components/ui/Text';
import {
  clearUpcoming,
  moveInQueue,
  playQueueIndex,
  removeFromQueue,
} from '@/services/audio/playbackService';
import { usePlaybackStore } from '@/stores/playbackStore';
import { toast } from '@/stores/uiStore';
import type { Track } from '@/types';
import { formatDuration } from '@/utils/format';
import { tap } from '@/utils/haptics';

export default function QueueSheet() {
  const bottomInset = useSheetBottomInset();
  const queue = usePlaybackStore((s) => s.queue);
  const index = usePlaybackStore((s) => s.index);

  const activeIndex = useSharedValue(-1);
  const targetIndex = useSharedValue(-1);
  const dragY = useSharedValue(0);

  const onPlay = useCallback((i: number) => {
    tap();
    void playQueueIndex(i).then((ok) => {
      if (!ok) toast.error('That track has no audio on this device.');
    });
  }, []);
  const onRemove = useCallback((i: number) => void removeFromQueue(i), []);
  const onMove = useCallback((from: number, to: number) => moveInQueue(from, to), []);

  const upcoming = queue.slice(index + 1);
  const upcomingSeconds = upcoming.reduce((sum, t) => sum + t.duration, 0);

  return (
    <SheetContainer
      mode="fill"
      title="Up next"
      right={
        queue.length > 1 ? (
          <Button
            label="Clear"
            variant="ghost"
            className="h-10 px-2"
            onPress={() => {
              clearUpcoming();
              toast.info('Queue cleared');
            }}
          />
        ) : null
      }
    >
      {queue.length === 0 ? (
        <EmptyState
          icon={ListMusic}
          title="Your queue is empty"
          description="Play a track or playlist and what comes next will appear here."
          actionLabel="Done"
          onAction={() => router.back()}
        />
      ) : (
        <TransitionFlatList<Track>
          data={queue}
          keyExtractor={(t, i) => `${t.id}:${i}`}
          scrollEnabled
          ListHeaderComponent={
            <Text variant="caption" className="px-5 pb-2">
              {upcoming.length} up next · {formatDuration(upcomingSeconds)}
            </Text>
          }
          renderItem={({ item, index: i }) => (
            <QueueRow
              track={item}
              index={i}
              count={queue.length}
              isCurrent={i === index}
              activeIndex={activeIndex}
              targetIndex={targetIndex}
              dragY={dragY}
              onPlay={onPlay}
              onRemove={onRemove}
              onMove={onMove}
            />
          )}
          contentContainerStyle={{ paddingBottom: bottomInset }}
          initialNumToRender={14}
          windowSize={7}
        />
      )}
    </SheetContainer>
  );
}
