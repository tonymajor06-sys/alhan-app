import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { createAlhanStyles, goBackOrHome, ScreenShell } from '@/components/alhan-ui';
import { tapFeedback } from '@/components/haptics';
import { AlhanPalette } from '@/constants/alhan-colors';
import { formatHourTime, PrayerHour, prayerHours } from '@/data/prayer-hours';
import { useThemedStyles } from '@/hooks/use-alhan-colors';
import { AppLanguage, updateSettings, useSettings } from '@/hooks/use-settings';
import { requestReminderPermission } from '@/notifications/feast-reminders';

const words: Record<AppLanguage, Record<string, string>> = {
  en: {
    title: 'Prayer of the Hours',
    subtitle: 'A notification every day at the hours of the Agpeya you choose',
    hint: 'Tap an hour to be reminded to pray it. Move its time with − and +.',
    earlier: 'Earlier',
    later: 'Later',
    denied: 'Notifications are turned off for Coptic Psalmody. You can allow them in your phone’s settings.',
  },
  ar: {
    title: 'صلوات السواعي',
    subtitle: 'رسالة كل يوم في ساعات الأجبية التي تختارها',
    hint: 'اختر الساعة لتصلك رسالة لتصليها. غيّر وقتها بـ − و +.',
    earlier: 'أبكر',
    later: 'أبعد',
    denied: 'الإشعارات متوقفة لتطبيق التسبحة القبطية. يمكنك السماح بها من إعدادات الهاتف.',
  },
};

const STEP = 15; // minutes
const DAY = 24 * 60;

// Settings > Notifications > Prayer of the Hours: the Agpeya's hours, each ticked to be reminded of it every day, at its
// usual time or the one chosen
export default function PrayerHoursScreen() {
  const settings = useSettings();
  const lang = settings.language;
  const t = words[lang];
  const rtl = lang === 'ar';
  const shared = useThemedStyles(createAlhanStyles);
  const styles = useThemedStyles(createStyles);
  const rowDirection = rtl ? shared.rowReverse : shared.row;
  const textAlign = rtl ? shared.alignRight : shared.alignLeft;
  const chosen = settings.prayerHours;

  const toggle = async (hour: PrayerHour) => {
    tapFeedback();
    const next = { ...chosen };
    if (typeof next[hour.id] === 'number') delete next[hour.id];
    else {
      if (!(await requestReminderPermission())) return Alert.alert(t.denied);
      next[hour.id] = hour.minutes;
    }
    updateSettings({ prayerHours: next });
  };
  const move = (hour: PrayerHour, by: number) => {
    tapFeedback();
    updateSettings({ prayerHours: { ...chosen, [hour.id]: (((chosen[hour.id] ?? hour.minutes) + by) % DAY + DAY) % DAY } });
  };

  return (
    <ScreenShell lang={lang} title={t.title} subtitle={t.subtitle} onBack={goBackOrHome}>
      <Text style={[styles.hint, textAlign]}>{t.hint}</Text>
      <View style={styles.group}>
        {prayerHours.map((hour, i) => {
          const on = typeof chosen[hour.id] === 'number';
          const minutes = chosen[hour.id] ?? hour.minutes;
          return (
            <View key={hour.id} style={i > 0 && styles.divider}>
              <Pressable
                onPress={() => toggle(hour)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [styles.row, rowDirection, pressed && styles.pressed]}>
                <View style={[styles.check, on && styles.checkOn]}>{on ? <Text style={styles.checkMark}>✓</Text> : null}</View>
                <View style={shared.rowTextWrap}>
                  <Text style={[styles.name, textAlign]}>{hour.name[lang]}</Text>
                  <Text style={[styles.sub, textAlign]}>{hour.remembers[lang]}</Text>
                </View>
                {!on ? <Text style={styles.time}>{formatHourTime(minutes, lang)}</Text> : null}
              </Pressable>
              {on ? (
                <View style={[styles.timeRow, rowDirection]}>
                  <Pressable
                    onPress={() => move(hour, -STEP)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t.earlier}: ${hour.name[lang]}`}
                    style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}>
                    <Text style={styles.stepText}>−</Text>
                  </Pressable>
                  <Text style={[styles.time, styles.timeOn]}>{formatHourTime(minutes, lang)}</Text>
                  <Pressable
                    onPress={() => move(hour, STEP)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t.later}: ${hour.name[lang]}`}
                    style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}>
                    <Text style={styles.stepText}>+</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </ScreenShell>
  );
}

const createStyles = (colors: AlhanPalette) =>
  StyleSheet.create({
    hint: { fontSize: 14, lineHeight: 20, color: colors.muted, marginBottom: 12 },
    group: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
      marginBottom: 8,
    },
    row: { alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 },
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
    sub: { fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 },
    time: { fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] },
    timeOn: { fontSize: 17, fontWeight: '700', color: colors.text, minWidth: 90, textAlign: 'center' },
    timeRow: { alignItems: 'center', justifyContent: 'center', gap: 18, paddingBottom: 12, paddingHorizontal: 16 },
    stepButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepText: { fontSize: 22, fontWeight: '600', color: colors.gold },
  });
