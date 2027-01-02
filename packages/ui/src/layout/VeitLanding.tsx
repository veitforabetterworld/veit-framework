import type { ReactNode } from 'react';
import { Text, View, type ImageSourcePropType, type ViewStyle } from 'react-native';
import { VeitPanel } from '../controls/VeitContent.js';
import { SPACE, withAlpha } from '../core/theme.js';
import { VeitIcon, type VeitIconType } from '../core/VeitIcon.js';
import { useVeitStage } from '../core/VeitStage.js';
import { VeitImage } from '../core/VeitImage';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitGrid } from './VeitPage.js';

/** Bausteine der Startseite für Gäste, in `VeitPage width="wide"`. */

/** Foto im Verhältnis 3:2: `source` von `veitAsset`, `alt` beschreibt es. */
export type VeitLandingPhoto = { source: ImageSourcePropType; alt: string };
export type VeitLandingPoint = { icon: VeitIconType; text: string };
export type VeitLandingFeature = { icon: VeitIconType; title: string; text: string };

/** Text und Foto nebeneinander, auf dem Handy darunter. */
function Beside({ photo, photoFirst = false, children }: { photo?: VeitLandingPhoto; photoFirst?: boolean; children: ReactNode }) {
  const { colors } = useVeitTheme();
  const row = useVeitStage() !== 'compact';
  const half: ViewStyle | null = row ? { flex: 1, minWidth: 0 } : null;
  if (!photo) return children;
  return (
    <View style={{ flexDirection: row ? (photoFirst ? 'row-reverse' : 'row') : 'column', alignItems: row ? 'center' : 'stretch', gap: SPACE[6] }}>
      <View style={half}>{children}</View>
      <View style={half}>
        <VeitImage source={photo.source} alt={photo.alt} style={{ width: '100%', height: undefined, aspectRatio: 3 / 2, borderRadius: 16, borderWidth: 1, borderColor: colors.border }} />
      </View>
    </View>
  );
}

function Points({ points }: { points: readonly VeitLandingPoint[] }) {
  const { colors } = useVeitTheme();
  return (
    <View style={{ gap: SPACE[3] }}>
      {points.map(({ icon, text }) => (
        <View key={text} style={{ flexDirection: 'row', gap: SPACE[3] }}>
          <VeitIcon icon={icon} color={colors.primary} />
          <VeitText style={{ flex: 1 }}>{text}</VeitText>
        </View>
      ))}
    </View>
  );
}

/** Anfang der Seite: Rubrik, großer Titel, Text, Stichpunkte, Knöpfe und Foto. */
export function VeitLandingHero({ eyebrow, title, titleAccent, description, points, actions, photo }: { eyebrow: string; title: string; titleAccent: string; description: string; points: readonly VeitLandingPoint[]; actions: ReactNode; photo: VeitLandingPhoto }) {
  const { colors } = useVeitTheme();
  const size = useVeitStage() === 'wide' ? { fontSize: 44, lineHeight: 52 } : { fontSize: 34, lineHeight: 41 };
  return (
    <Beside photo={photo}>
      <View style={{ gap: SPACE[5], paddingVertical: SPACE[4] }}>
        <View style={{ gap: SPACE[2] }}>
          <VeitText variant="small" tone="muted">
            {eyebrow}
          </VeitText>
          <VeitText variant="display" style={size}>
            {title}{' '}
            <Text style={{ color: colors.primary }}>{titleAccent}</Text>
          </VeitText>
        </View>
        <VeitText tone="muted" style={{ fontSize: 17, lineHeight: 26 }}>
          {description}
        </VeitText>
        <Points points={points} />
        {actions}
      </View>
    </Beside>
  );
}

/**
 * Abschnitt mit Rubrik, Titel, Text, Foto und Stichpunkten auf Wunsch. Darunter Funktionen als Karten (`numbered` für
 * Schritte) oder Eigenes, z. B. Preise.
 */
export function VeitLandingSection({ kicker, title, lead, photo, photoFirst, points, features, numbered = false, children }: { kicker?: string; title: string; lead?: string; photo?: VeitLandingPhoto; photoFirst?: boolean; points?: readonly VeitLandingPoint[]; features?: readonly VeitLandingFeature[]; numbered?: boolean; children?: ReactNode }) {
  const { colors } = useVeitTheme();
  return (
    <View style={{ gap: SPACE[6], paddingTop: SPACE[8] }}>
      <Beside photo={photo} photoFirst={photoFirst}>
        <View style={{ gap: SPACE[1] }}>
          {kicker ? (
            <VeitText variant="label" tone="primary">
              {kicker}
            </VeitText>
          ) : null}
          <VeitText variant="heading">{title}</VeitText>
          {lead ? <VeitText tone="muted">{lead}</VeitText> : null}
          {points ? (
            <View style={{ paddingTop: SPACE[3] }}>
              <Points points={points} />
            </View>
          ) : null}
        </View>
      </Beside>
      {features ? (<VeitGrid min={300}>
        {features.map((feature, index) => (
          <VeitPanel key={feature.title} style={{ flexGrow: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[3] }}>
              <View style={{ width: 40, height: 40, borderRadius: numbered ? 20 : 8, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.primary, 0.12) }}>
                <VeitIcon icon={feature.icon} color={colors.primary} />
              </View>
              <VeitText variant="title" style={{ flex: 1 }}>
                {numbered ? `${index + 1}. ${feature.title}` : feature.title}
              </VeitText>
            </View>
            <VeitText tone="muted">{feature.text}</VeitText>
          </VeitPanel>
        ))}
      </VeitGrid>) : null}
      {children}
    </View>
  );
}

/** Abschluss: hervorgehobene Karte mit Titel, Text und Knöpfen. */
export function VeitLandingCallToAction({ title, text, actions }: { title: string; text: string; actions: ReactNode }) {
  return (
    <VeitPanel style={{ alignItems: 'center', padding: SPACE[6], marginTop: SPACE[8] }}>
      <VeitText variant="heading" center>
        {title}
      </VeitText>
      <VeitText tone="muted" center style={{ maxWidth: 640 }}>
        {text}
      </VeitText>
      {actions}
    </VeitPanel>
  );
}
