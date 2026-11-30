import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { createAlhanStyles, goBackOrHome, openHymnPage, ScreenShell } from './alhan-ui';
import { ListSearch } from './hymn-search';
import { ListGroup, ListRow, SectionHeader } from './lists';
import { displayTitle } from '../data/arabic-titles';
import { hymnsForEverySaint, hymnsOfSaint, saintHymnKind, saintsInOrder, storyOfSaint } from '../data/calendar-day';
import { formatGregorianDate, toArabicDigits } from '../data/coptic-calendar';
import { titleLines } from '../data/hymn-titles';
import { Hymn, seasons } from '../data/hymns';
import { copticDayName, nextFeast, saintSortKey } from '../data/saints';
import { StSaintTab, stSaints } from '../data/st-saints';
import { useThemedStyles } from '../hooks/use-alhan-colors';
import { useSettings } from '../hooks/use-settings';
import { useTodayJdn } from '../hooks/use-today';

type Order = 'traditional' | 'alphabetical' | 'upcoming';

const words = {
  en: {
    traditional: 'Traditional', alphabetical: 'Alphabetical', upcoming: 'Upcoming', general: 'For Every Saint', saints: 'The Saints',
    byKind: 'By kind of hymn', hymns: 'Hymns', story: 'Read the story', notFound: 'Not found',
  },
  ar: {
    traditional: 'تقليدي', alphabetical: 'أبجدي', upcoming: 'القادمة', general: 'لكل القديسين', saints: 'القديسون',
    byKind: 'حسب نوع اللحن', hymns: 'الألحان', story: 'اقرأ السيرة', notFound: 'غير موجود',
  },
};

function OrderSwitch({ order, setOrder }: { order: Order; setOrder: (order: Order) => void }) {
  const lang = useSettings().language;
  const styles = useThemedStyles(createAlhanStyles);
  return (
    <View style={[styles.segmented, lang === 'ar' ? styles.rowReverse : styles.row]}>
      {(['traditional', 'alphabetical', 'upcoming'] as const).map((value) => (
        <Pressable
          key={value}
          onPress={() => setOrder(value)}
          accessibilityRole="button"
          accessibilityState={{ selected: order === value }}
          style={[styles.segment, order === value && styles.segmentActive]}>
          <Text style={[styles.segmentText, order === value && styles.segmentTextActive]} numberOfLines={1} adjustsFontSizeToFit>
            {words[lang][value]}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const openSaint = (saint: string) => router.push({ pathname: '/hymns/[season]/saint/[saint]', params: { season: 'other', saint } });

// Hymns > Other: the saints (Traditional, Alphabetical or Upcoming), each opening on a page with all of their hymns,
// "For Every Saint" first; then the lists by kind of hymn (Veneration, Other Doxologies...) as before
export function SaintList() {
  const lang = useSettings().language;
  const isRTL = lang === 'ar';
  const today = useTodayJdn();
  const [order, setOrder] = useState<Order>('traditional');
  const t = words[lang];
  const other = seasons.find((s) => s.id === 'other');

  const feast = (id: string) => nextFeast(stSaints[id].days, today);
  const dayNames = (id: string) => stSaints[id].days.map(([month, day]) => copticDayName(month, day, lang)).join(' · ');
  const sortName = (id: string) => saintSortKey(stSaints[id].name[lang], lang);
  const alphabetical = [...saintsInOrder].sort((a, b) => sortName(a).localeCompare(sortName(b), lang));
  // Saints with no day known go last, by name
  const upcoming = [...alphabetical].sort((a, b) => (feast(a)?.jdn ?? Infinity) - (feast(b)?.jdn ?? Infinity));
  const shown = order === 'traditional' ? saintsInOrder : order === 'alphabetical' ? alphabetical : upcoming;

  return (
    <>
      <OrderSwitch order={order} setOrder={setOrder} />
      <ListGroup
        rows={[
          <ListRow key="general" title={t.general} onPress={() => openSaint('every-saint')} />,
          ...shown.map((id) => {
            const next = feast(id);
            return (
              <ListRow
                key={id}
                title={stSaints[id].name[lang]}
                sub={
                  order === 'upcoming' && next
                    ? `${copticDayName(next.month, next.day, lang)} · ${formatGregorianDate(next.jdn, lang)}`
                    : dayNames(id) || null
                }
                audio={hymnsOfSaint(id).some(({ hymn }) => hymn.versions.some((v) => v.audio))}
                onPress={() => openSaint(id)}
              />
            );
          }),
        ]}
      />
      {other ? (
        <>
          <SectionHeader title={t.byKind} />
          <ListGroup
            rows={other.services.map((service, index) => (
              <ListRow
                key={service.id}
                title={displayTitle(service, lang)}
                lead={isRTL ? toArabicDigits(index + 1) : String(index + 1)}
                onPress={() =>
                  router.push({ pathname: '/hymns/[season]/[service]', params: { season: 'other', service: service.id } })
                }
              />
            ))}
          />
        </>
      ) : null}
    </>
  );
}

// One saint of Hymns > Other with every hymn for them, by kind (Veneration, Doxology, Intercessions, Praxis Response,
// Gospel Response, Verses of the Cymbals), and their story when the app has it. "every-saint" is the hymns for all.
export function SaintPage({ saint }: { saint: string }) {
  const settings = useSettings();
  const lang = settings.language;
  const isRTL = lang === 'ar';
  const today = useTodayJdn();
  const t = words[lang];
  const known = stSaints[saint];
  const everySaint = saint === 'every-saint';

  if (!known && !everySaint) {
    return (
      <ScreenShell lang={lang} title={t.notFound} onBack={goBackOrHome}>
        {null}
      </ScreenShell>
    );
  }

  const hymns = everySaint ? hymnsForEverySaint() : hymnsOfSaint(saint);
  const story = everySaint ? undefined : storyOfSaint(saint);
  const next = known ? nextFeast(known.days, today) : null;
  // "Veneration", or "Veneration 2" for a saint's second one
  const label = (i: number) => {
    const kind = saintHymnKind[hymns[i].tab]?.[lang] ?? '';
    const same = hymns.filter((h) => h.tab === hymns[i].tab);
    const n = same.indexOf(hymns[i]) + 1;
    return same.length > 1 ? `${kind} ${isRTL ? toArabicDigits(n) : n}` : kind;
  };

  return (
    <ScreenShell
      lang={lang}
      title={everySaint ? t.general : known.name[lang]}
      subtitle={next ? `${copticDayName(next.month, next.day, lang)} · ${formatGregorianDate(next.jdn, lang)}` : null}
      onBack={goBackOrHome}>
      {story ? (
        <ListGroup
          rows={[
            <ListRow
              key="story"
              title={t.story}
              sub={story.story[lang].slice(0, 90).trim() + '…'}
              onPress={() => router.push({ pathname: '/saints/[id]', params: { id: story.id } })}
            />,
          ]}
        />
      ) : null}
      <SectionHeader title={t.hymns} />
      <ListGroup
        rows={hymns.map(({ hymn }, i) => {
          const { main } = titleLines(hymn, lang, settings.titleStyle);
          return (
            <ListRow
              key={hymn.id}
              title={everySaint ? main : label(i)}
              sub={everySaint ? saintHymnKind[hymns[i].tab]?.[lang] : main}
              audio={hymn.versions.some((v) => v.audio)}
              onPress={() => openHymnPage(hymn.id)}
            />
          );
        })}
      />
    </ScreenShell>
  );
}

// A list inside the Other tab of Hymns, made from Spirit & Truth's Saint Selection: Traditional and Alphabetical as Spirit & Truth
// switches them, and Upcoming by each saint's next feast day. Hymns sung for every saint come first in the last two.
export function SaintTab({ tab }: { tab: StSaintTab }) {
  const settings = useSettings();
  const lang = settings.language;
  const today = useTodayJdn();
  const [order, setOrder] = useState<Order>('traditional');
  const t = words[lang];

  const row = (hymn: Hymn, sub?: string) => {
    const { main, coptic } = titleLines(hymn, lang, settings.titleStyle);
    return (
      <ListRow
        key={hymn.id}
        title={main}
        coptic={coptic}
        sub={sub}
        audio={hymn.versions.some((v) => v.audio)}
        onPress={() => openHymnPage(hymn.id)}
      />
    );
  };

  const saintFor = (hymn: Hymn) => stSaints[tab.saintOf[hymn.id]];
  const general = tab.hymns.filter((hymn) => !saintFor(hymn));
  const named = tab.hymns.filter((hymn) => saintFor(hymn));
  const sortName = (hymn: Hymn) => saintSortKey(saintFor(hymn).name[lang], lang);
  const feast = (hymn: Hymn) => nextFeast(saintFor(hymn).days, today);
  const feastDate = (hymn: Hymn) => {
    const next = feast(hymn);
    return next ? `${copticDayName(next.month, next.day, lang)} · ${formatGregorianDate(next.jdn, lang)}` : undefined;
  };

  const alphabetical = [...named].sort((a, b) => sortName(a).localeCompare(sortName(b), lang));
  // Saints with no day known go last, by name
  const upcoming = [...alphabetical].sort((a, b) => (feast(a)?.jdn ?? Infinity) - (feast(b)?.jdn ?? Infinity));

  const list = (
    <>
      <OrderSwitch order={order} setOrder={setOrder} />
      {order === 'traditional' ? (
        <ListGroup rows={tab.hymns.map((hymn) => row(hymn))} />
      ) : (
        <>
          {general.length > 0 ? (
            <>
              <SectionHeader title={t.general} />
              <ListGroup rows={general.map((hymn) => row(hymn))} />
              <SectionHeader title={t.saints} />
            </>
          ) : null}
          <ListGroup rows={(order === 'alphabetical' ? alphabetical : upcoming).map((hymn) => row(hymn, order === 'upcoming' ? feastDate(hymn) : undefined))} />
        </>
      )}
    </>
  );

  return (
    <ScreenShell lang={lang} title={displayTitle(tab, lang)} onBack={goBackOrHome}>
      {tab.id === 'veneration' || tab.id === 'other-doxologies' ? <ListSearch within={tab.id}>{list}</ListSearch> : list}
    </ScreenShell>
  );
}
