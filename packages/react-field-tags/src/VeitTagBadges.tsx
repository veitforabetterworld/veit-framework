import { tagColor, tagsForRecordDisplayByIds, type FieldTag } from '@veit/field-tags';
import { SPACE, useVeitTheme, VeitColorDot, VeitIcon, VeitPressable, VeitText, withAlpha } from '@veit/ui';
import { X } from 'lucide-react-native';
import { View } from 'react-native';

/** Farbiger Tag; mit `onRemove` samt Kreuz, mit `onPress` als Knopf, z. B. zum Filtern. */
export function VeitTagBadge({ name, color, onPress, remove, selected }: { name: string; color?: string | null; onPress?: () => void; remove?: { label: string; onPress: () => void }; selected?: boolean }) {
  const { colors } = useVeitTheme();
  const hex = tagColor({ hex_color: color });
  const pill = { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: SPACE[2], paddingVertical: 3, borderRadius: 999, borderWidth: 1, maxWidth: '100%', borderColor: selected ? colors.primary : withAlpha(hex, 0.5), backgroundColor: withAlpha(hex, 0.14) } as const;
  const content = (
    <>
      <VeitColorDot color={hex} size={10} />
      <VeitText variant="small" lines={1} style={{ flexShrink: 1 }}>{name}</VeitText>
    </>
  );
  if (onPress) return <VeitPressable label={name} pressed={selected} onPress={onPress} hitSlop={8} style={pill}>{content}</VeitPressable>;
  return (
    <View style={pill}>
      {content}
      {remove ? (
        <VeitPressable label={remove.label} onPress={remove.onPress} hitSlop={12}>
          <VeitIcon icon={X} size={16} color={colors.mutedForeground} />
        </VeitPressable>
      ) : null}
    </View>
  );
}

/** Tags eines Eintrags mit ihren übergeordneten, z. B. „Werbung“ und „Plakat“. */
export function VeitTagBadges({ allTags, tagIds, fieldId, onPress }: { allTags: readonly FieldTag[]; tagIds: readonly number[]; fieldId?: number; onPress?: (tagId: number) => void }) {
  const tags = tagsForRecordDisplayByIds([...tagIds], [...allTags], fieldId);
  if (tags.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[1] }}>
      {tags.map((tag) => (
        <VeitTagBadge key={tag.id} name={tag.name} color={tag.hex_color} onPress={onPress ? () => onPress(tag.id) : undefined} />
      ))}
    </View>
  );
}
