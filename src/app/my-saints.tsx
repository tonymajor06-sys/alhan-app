import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { createAlhanStyles, goBackOrHome, ScreenShell } from '@/components/alhan-ui';
import { tapFeedback } from '@/components/haptics';
import { SectionHeader } from '@/components/lists';
import { AlhanPalette } from '@/constants/alhan-colors';
import { hymnsOfSaint, saintsInOrder } from '@/data/calendar-day';
import { copticDayName } from '@/data/saints';
import { normalizeForSearch, searchMatcher } from '@/data/search';
import { stSaints } from '@/data/st-saints';
import { useAlhanColors, useThemedStyles } from '@/hooks/use-alhan-colors';
import { AppLanguage, updateSettings, useSettings } from '@/hooks/use-settings';

const words: Record<AppLanguage, Record<string, string>> = {
  en: {
    title: 'Saints to be reminded of',
    subtitle: 'A notification in the morning of their day, with the Coptic date',
    all: 'Every saint with a Veneration',
    chosen: 'Only the saints I choose',
    allHint: 'You get a reminder on the day of every saint who has a Veneration in the app.',
    chosenHint: 'Tap the saints of your church and the saints you love. A saint without a Veneration opens their hymns.',
    yours: 'Your saints',
    everySaint: 'All the saints',
    search: 'Find a saint',
    noDay: 'Day not known, so no reminder',
    veneration: 'Veneration',
    none: 'No saint found.',
    off: "Saints' days reminders are off. Turn them on in Settings to get these.",
  },
  ar: {
    title: 'القديسون للتذكير',
    subtitle: 'رسالة صباح يوم تذكارهم، مع التاريخ القبطي',
    all: 'كل قديس له تمجيد',
    chosen: 'القديسون الذين أختارهم فقط',
    allHint: 'تصلك رسالة في يوم كل قديس له تمجيد في التطبيق.',
    chosenHint: 'اختر قديسي كنيستك والقديسين الذين تحبهم. القديس الذي ليس له تمجيد تُفتح ألحانه.',
    yours: 'قديسوك',
    everySaint: 'كل القديسين',
    search: 'ابحث عن قديس',
    noDay: 'يومه غير معروف، فلا تذكير',
    veneration: 'تمجيد',
    none: 'لم يوجد قديس.',
    off: 'تذكير أعياد القديسين متوقف. فعّله من الإعدادات لتصلك هذه الرسائل.',
  },
};

// Settings > Saints' days: every saint with a Veneration, or only the saints chosen here (any saint of Hymns of the
// Saints, by Spirit & Truth's order, the chosen ones first)
export default function MySaintsScreen() {
  const settings = useSettings();
  const lang = settings.language;
  const t = words[lang];
  const rtl = lang === 'ar';
  const shared = useThemedStyles(createAlhanStyles);
  const styles = useThemedStyles(createStyles);
  const colors = useAlhanColors();
  const rowDirection = rtl ? shared.rowReverse : shared.row;
  const textAlign = rtl ? shared.alignRight : shared.alignLeft;
  const [query, setQuery] = useState('');
  const chosen = settings.saintRemindersFor === 'chosen';
  const mine = settings.mySaints.filter((id) => stSaints[id]);

  const found = useMemo(() => {
    const match = searchMatcher(query);
    if (!match) return saintsInOrder;
    return saintsInOrder.filter((id) => match.all(normalizeForSearch(`${stSaints[id].name.en} ${stSaints[id].name.ar}`)));
  }, [query]);

  // Ticking a saint chooses "Only the saints I choose"
  const toggle = (id: string) => {
    tapFeedback();
    const next = mine.includes(id) ? mine.filter((s) => s !== id) : [...mine, id];
    updateSettings({ mySaints: next, saintRemindersFor: 'chosen' });
  };

  const row = (id: string, first: boolean) => {
    const saint = stSaints[id];
    const on = mine.includes(id);
    const days = saint.days.map(([m, d]) => copticDayName(m, d, lang)).join(' · ');
    const hasVeneration = hymnsOfSaint(id).some((h) => h.tab === 'veneration');
    return (
      <Pressable
        key={id}
        onPress={() => toggle(id)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        style={({ pressed }) => [styles.row, rowDirection, !first && styles.divider, pressed && styles.pressed]}>
        <View style={[styles.check, on && styles.checkOn]}>{on ? <Text style={styles.checkMark}>✓</Text> : null}</View>
        <View style={shared.rowTextWrap}>
          <Text style={[styles.name, textAlign]}>{saint.name[lang]}</Text>
          <Text style={[styles.sub, textAlign]}>
            {days || t.noDay}
            {days && hasVeneration ? ` · ${t.veneration}` : ''}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <ScreenShell lang={lang} title={t.title} subtitle={t.subtitle} onBack={goBackOrHome}>
      {!settings.saintReminders ? <Text style={[styles.note, textAlign]}>{t.off}</Text> : null}
      <View style={[shared.segmented, rowDirection]}>
        {(['all', 'chosen'] as const).map((value) => {
          const active = settings.saintRemindersFor === value;
          return (
            <Pressable
              key={value}
              onPress={() => updateSettings({ saintRemindersFor: value })}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[shared.segment, active && shared.segmentActive]}>
              <Text style={[shared.segmentText, active && shared.segmentTextActive]} numberOfLines={2} adjustsFontSizeToFit>
                {t[value]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.hint, textAlign]}>{chosen ? t.chosenHint : t.allHint}</Text>

      {mine.length ? (
        <>
          <SectionHeader title={t.yours} />
          <View style={styles.group}>{mine.map((id, i) => row(id, i === 0))}</View>
        </>
      ) : null}

      <SectionHeader title={t.everySaint} />
      <View style={[shared.searchField, rowDirection, { marginBottom: 12 }]}>
        <Text style={shared.searchIcon}>⌕</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t.search}
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          accessibilityLabel={t.search}
          style={[shared.searchInput, textAlign]}
        />
      </View>
      {found.length ? (
        <View style={styles.group}>{found.map((id, i) => row(id, i === 0))}</View>
      ) : (
        <Text style={[shared.emptyText, textAlign]}>{t.none}</Text>
      )}
    </ScreenShell>
  );
}

const createStyles = (colors: AlhanPalette) =>
  StyleSheet.create({
    hint: { fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 10, marginBottom: 6 },
    note: { fontSize: 14, lineHeight: 20, color: colors.fast, marginBottom: 12 },
    group: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
      marginBottom: 8,
    },
    row: { alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    pressed: { backgroundColor: colors.surfacePressed },
    check: {
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkOn: { backgroundColor: colors.gold, borderColor: colors.gold },
    checkMark: { fontSize: 15, fontWeight: '900', color: colors.onGold },
    name: { fontSize: 17, fontWeight: '600', color: colors.text },
    sub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  });
