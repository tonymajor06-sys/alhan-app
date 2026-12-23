import { router, useLocalSearchParams } from 'expo-router';
import { Image, Pressable, Text, View } from 'react-native';

import { createAlhanStyles, goBackOrHome, ScreenShell, strings, withoutNumber } from '@/components/alhan-ui';
import { pressFeedback } from '@/components/haptics';
import { ListSearch } from '@/components/hymn-search';
import { hymnTracks } from '@/components/hymn-tracks';
import { ListGroup, ListRow, localDigits } from '@/components/lists';
import { SaintList } from '@/components/saint-tab';
import { seasonArt } from '@/constants/season-art';
import { displayTitle } from '@/data/arabic-titles';
import { toArabicDigits } from '@/data/coptic-calendar';
import { flattenHymns, seasons, Service } from '@/data/hymns';
import { SeasonSection, seasonSections } from '@/data/season-feasts';
import { useThemedStyles } from '@/hooks/use-alhan-colors';
import { playQueue } from '@/hooks/use-audio-queue';
import { useSettings } from '@/hooks/use-settings';

const seasonPlay = {
  en: { play: (n: number) => `▶ Play all · ${n} ${n === 1 ? 'hymn' : 'hymns'}` },
  ar: { play: (n: number) => `▶ تشغيل الكل · ${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'ألحان' : 'لحن'}` },
};

export async function generateStaticParams(): Promise<Record<string, string>[]> {
  return seasons.map((s) => ({ season: s.id }));
}

// One season: its picture, when it is prayed, and its services
export default function SeasonScreen() {
  // feast: one of the Minor Feasts of the Lord, opened on its own page from the season's list of feasts
  // (feast/[feast].tsx shows this screen for it)
  const { season: seasonId, feast: feastSlug } = useLocalSearchParams<{ season: string; feast?: string }>();
  const { language: lang } = useSettings();
  const t = strings[lang];
  const styles = useThemedStyles(createAlhanStyles);
  const isRTL = lang === 'ar';
  const rowDirection = isRTL ? styles.rowReverse : styles.row;
  const textAlign = isRTL ? styles.alignRight : styles.alignLeft;
  const season = seasons.find((s) => s.id === seasonId);

  if (!season) {
    return (
      <ScreenShell lang={lang} title={t.notFound} onBack={goBackOrHome}>
        {null}
      </ScreenShell>
    );
  }

  // The Minor Feasts of the Lord are listed feast by feast: the season's page lists the feasts, and each feast opens on
  // a page of its own with its services
  const sections = seasonSections(season);
  const feastTitle = (section: SeasonSection) =>
    lang === 'ar' ? displayTitle(section.services[0], lang).split(': ')[0] : (section.feast ?? '');
  const openFeast = feastSlug ? sections.find((x) => x.slug === feastSlug) : undefined;
  const shown = openFeast ? openFeast.services : season.services;

  const art = seasonArt[season.id];
  // Every hymn of the season (or the feast) with a recording, in the order of its services, to listen to one after
  // another (2026-12-22, the owner's request, instead of saving the season offline). A recording in more than one
  // service plays once.
  const seenFiles = new Set<string>();
  const seasonTracks = hymnTracks(
    shown.flatMap((service) => flattenHymns(service.hymns)),
    lang
  ).filter((track) => {
    const key = track.file ?? track.hymnId;
    if (seenFiles.has(key)) return false;
    seenFiles.add(key);
    return true;
  });
  const playSeason = (shuffle: boolean) => {
    pressFeedback();
    playQueue(seasonTracks, 0, 'single', shuffle);
  };
  const serviceName = (service: Service) => {
    const name = displayTitle(service, lang);
    return name.includes(': ') ? name.split(': ').slice(1).join(': ') : name;
  };

  const serviceRows = (services: Service[]) => (
    <ListGroup
      rows={services.map((service, index) => (
        <ListRow
          key={service.id}
          title={serviceName(service)}
          lead={localDigits(index + 1, isRTL)}
          onPress={() =>
            router.push({ pathname: '/hymns/[season]/[service]', params: { season: season.id, service: service.id } })
          }
        />
      ))}
    />
  );
  const feastSections = sections.filter((x) => x.feast);
  const list = openFeast ? (
    serviceRows(openFeast.services)
  ) : (
    <>
      {sections
        .filter((x) => !x.feast)
        .map((x, i) => (
          <View key={`section-${i}`}>{serviceRows(x.services)}</View>
        ))}
      {feastSections.length > 0 ? (
        <ListGroup
          rows={feastSections.map((section, index) => (
            <ListRow
              key={section.slug}
              title={feastTitle(section)}
              lead={localDigits(index + 1, isRTL)}
              onPress={() =>
                router.push({ pathname: '/hymns/[season]/feast/[feast]', params: { season: season.id, feast: section.slug! } })
              }
            />
          ))}
        />
      ) : null}
    </>
  );

  return (
    <ScreenShell
      lang={lang}
      title={openFeast ? feastTitle(openFeast) : withoutNumber(displayTitle(season, lang))}
      subtitle={openFeast ? withoutNumber(displayTitle(season, lang)) : null}
      onBack={goBackOrHome}>
      {art && !openFeast ? (
        <View style={[styles.seasonHeader, rowDirection]}>
          <Image source={art.image} style={styles.seasonHeaderImage} accessibilityIgnoresInvertColors />
          <Text style={[styles.seasonHeaderAbout, textAlign]}>{art.about[lang]}</Text>
        </View>
      ) : null}
      {seasonTracks.length > 0 ? (
        <View style={[styles.audioControls, styles.playlistActions, rowDirection]}>
          <Pressable
            onPress={() => playSeason(false)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.controlButton, styles.playAllButton, pressed && styles.pressed]}>
            <Text style={[styles.controlText, styles.playAllText]}>{seasonPlay[lang].play(seasonTracks.length)}</Text>
          </Pressable>
          <Pressable
            onPress={() => playSeason(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}>
            <Text style={styles.controlText}>{t.shufflePlay}</Text>
          </Pressable>
        </View>
      ) : null}
      {/* Other lists the saints, each opening on a page with their Veneration, Doxology, Intercessions... */}
      {season.id === 'other' ? (
        <ListSearch within={season.id}>
          <SaintList />
        </ListSearch>
      ) : (
        list
      )}
    </ScreenShell>
  );
}
