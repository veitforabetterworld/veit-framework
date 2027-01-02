import { searchAddressSuggestions, type AddressSuggestion, type PostalAddress } from '@veit/address';
import { SPACE, useVeitStage, useVeitUiLocale, VeitField, VeitList, VeitListItem, VeitText } from '@veit/ui';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { addressTextsFor } from './texts.js';

/** Ab so vielen Zeichen wird gesucht, nach einer kurzen Pause beim Tippen. */
const SEARCH_FROM = 3;
const PAUSE_MS = 400;

/** Postanschrift. Vorschläge zur Straße (OpenStreetMap) füllen auch PLZ, Ort und Land aus. */
export function VeitAddressFields({ value, onChange, disabled, withExtra }: { value: PostalAddress; onChange: (value: PostalAddress) => void; disabled?: boolean; withExtra?: boolean }) {
  const texts = addressTextsFor(useVeitUiLocale());
  const wide = useVeitStage() !== 'compact';
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<readonly AddressSuggestion[]>([]);
  const country = useRef(value.countryCode);
  country.current = value.countryCode;
  const patch = (part: Partial<PostalAddress>) => onChange({ ...value, ...part });

  useEffect(() => {
    setFound([]);
    if (typed.trim().length < SEARCH_FROM) return;
    let live = true;
    const timer = setTimeout(() => {
      searchAddressSuggestions(typed.trim(), { countryCode: country.current || undefined }).then(
        (rows) => live && setFound(rows),
        // Ohne Vorschläge tippt man die Anschrift eben ab.
        () => undefined,
      );
    }, PAUSE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [typed]);

  return (
    <View style={{ gap: SPACE[3] }}>
      <VeitField
        label={texts.street}
        value={value.street}
        disabled={disabled}
        autoComplete="street-address"
        onChangeText={(street) => {
          patch({ street });
          setTyped(street);
        }}
      />
      {found.length > 0 ? (
        <View style={{ gap: SPACE[1] }}>
          <VeitList>
            {found.map((hit) => (
              <VeitListItem
                key={hit.id}
                title={hit.label}
                trailing={<View />}
                onPress={() => {
                  setTyped('');
                  patch({ street: hit.street, postalCode: hit.postalCode, city: hit.city, countryCode: hit.countryCode });
                }}
              />
            ))}
          </VeitList>
          <VeitText variant="small" tone="muted">
            © OpenStreetMap
          </VeitText>
        </View>
      ) : null}
      {withExtra ? <VeitField label={texts.extra} value={value.addressExtra ?? ''} disabled={disabled} autoComplete="address-line2" onChangeText={(text) => patch({ addressExtra: text || null })} /> : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: SPACE[3] }}>
        <View style={wide ? { width: 120 } : null}>
          <VeitField label={texts.postalCode} value={value.postalCode} disabled={disabled} autoComplete="postal-code" onChangeText={(postalCode) => patch({ postalCode })} />
        </View>
        <View style={wide ? { flex: 1 } : null}>
          <VeitField label={texts.city} value={value.city} disabled={disabled} autoComplete="postal-address-locality" onChangeText={(city) => patch({ city })} />
        </View>
        <View style={wide ? { width: 96 } : null}>
          <VeitField label={texts.country} value={value.countryCode} disabled={disabled} autoComplete="country" autoCapitalize="characters" maxLength={2} onChangeText={(code) => patch({ countryCode: code.toUpperCase() })} />
        </View>
      </View>
    </View>
  );
}
