import { EntryIcon } from "@/components/entry-icon";
import { useToast } from "@/components/toast";
import { Button, IconButton, Txt } from "@/components/ui";
import { Fonts, GUTTER, useColors } from "@/constants/theme";
import { useAuth } from "@/contexts/auth-context";
import { type SortOrder, usePreferences } from "@/contexts/preferences-context";
import { useVault } from "@/contexts/vault-context";
import { useBiometricOffer } from "@/services/biometric-device";
import type { PasswordEntry } from "@/types/password";
import { accountOf } from "@/utils/account";
import { CLIPBOARD_CLEAR_SECONDS, copySecret } from "@/utils/clipboard";
import { checkVault, isLogin } from "@/utils/health";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ALL = "All";

const SORTS: { order: SortOrder; label: string }[] = [
  { order: "name", label: "Name" },
  { order: "changed", label: "Last changed" },
  { order: "added", label: "Newest" },
];

interface Filter {
  name: string;
  includes: (entry: PasswordEntry) => boolean;
}

/** Only filters that would show something, then the user's own categories */
const filtersFor = (entries: PasswordEntry[]): Filter[] => {
  const { weak, reused, old } = checkVault(entries, Date.now());
  const builtIn: Filter[] = [
    { name: "Favourites", includes: (e) => !!e.favourite },
    { name: "Weak", includes: (e) => weak.has(e.id) },
    { name: "Reused", includes: (e) => reused.has(e.id) },
    { name: "Old", includes: (e) => old.has(e.id) },
    { name: "Cards", includes: (e) => e.kind === "card" },
    { name: "Notes", includes: (e) => e.kind === "note" },
  ];
  const categories = new Set(entries.map((e) => e.category?.trim() ?? ""));
  for (const { name } of builtIn) categories.delete(name);
  categories.delete(ALL);
  categories.delete("");
  return [
    { name: ALL, includes: () => true },
    ...builtIn.filter((filter) => entries.some(filter.includes)),
    ...[...categories].sort().map((name) => ({
      name,
      includes: (e: PasswordEntry) => e.category?.trim() === name,
    })),
  ];
};

/** Favourites first. The entries arrive sorted by name. */
const sorted = (entries: PasswordEntry[], order: SortOrder) =>
  [...entries].sort(
    (a, b) =>
      Number(!!b.favourite) - Number(!!a.favourite) ||
      (order === "changed"
        ? b.updatedAt - a.updatedAt
        : order === "added"
          ? b.createdAt - a.createdAt
          : 0),
  );

const subtitle = (entry: PasswordEntry): string => {
  if (entry.kind === "card") return `Ends in ${entry.card?.number.slice(-4)}`;
  if (entry.kind === "note") return entry.notes?.split("\n")[0] ?? "";
  const { username, email } = accountOf(entry);
  return username || email || entry.website || "";
};

export default function VaultScreen() {
  const { logout, masterPassword } = useAuth();
  const { entries, failed, reload } = useVault();
  const { sort, setPreferences } = usePreferences();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  useBiometricOffer(masterPassword, toast);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(ALL);

  const all = entries ?? [];
  const filters = filtersFor(all);
  // The chosen filter disappears when its last entry does
  const active = filters.find((f) => f.name === filter) ?? filters[0];
  const q = query.trim().toLowerCase();
  const shown = sorted(
    all.filter(
      (e) =>
        active.includes(e) &&
        (!q ||
          [e.title, e.username, e.email, e.website, e.category].some((text) =>
            text?.toLowerCase().includes(q),
          )),
    ),
    sort,
  );
  const noun = shown.every(isLogin) ? "login" : "item";

  const copy = async (entry: PasswordEntry) => {
    const card = entry.kind === "card";
    await copySecret(card ? (entry.card?.number ?? "") : entry.password);
    toast(
      `${entry.title} ${card ? "number" : "password"} copied for ${CLIPBOARD_CLEAR_SECONDS} seconds`,
    );
  };

  const chooseSort = () =>
    Alert.alert(
      "Sort by",
      "Favourites always come first.",
      SORTS.map(({ order, label }) => ({
        text: order === sort ? `${label} (now)` : label,
        onPress: () => setPreferences({ sort: order }),
      })),
      { cancelable: true },
    );

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Txt variant="title" accessibilityRole="header" style={styles.fill}>
          {all.length === 0
            ? "Vault"
            : `${shown.length} ${noun}${shown.length === 1 ? "" : "s"}`}
        </Txt>
        {all.length > 1 && (
          <IconButton icon="swap-vertical" label="Sort" onPress={chooseSort} />
        )}
        <IconButton
          icon="settings-outline"
          label="Settings"
          onPress={() => router.push("/settings")}
        />
        <IconButton
          icon="lock-closed-outline"
          label="Lock vault"
          onPress={logout}
        />
      </View>

      {filters.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.filters}
          contentContainerStyle={styles.filtersContent}
        >
          {filters.map(({ name }) => {
            const on = name === active.name;
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(name)}
                style={[
                  styles.filter,
                  { backgroundColor: on ? colors.text : colors.sunken },
                ]}
              >
                <Txt
                  variant="small"
                  style={{
                    fontFamily: Fonts.semibold,
                    color: on ? colors.background : colors.text,
                  }}
                >
                  {name}
                </Txt>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <FlatList
        data={shown}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: "/login/[id]",
                  params: { id: item.id },
                })
              }
              style={({ pressed }) => [
                styles.rowMain,
                { opacity: pressed ? 0.55 : 1 },
              ]}
            >
              <EntryIcon entry={item} size={34} />
              <View style={styles.rowText}>
                <Txt variant="item" numberOfLines={1}>
                  {item.title}
                </Txt>
                {!!subtitle(item) && (
                  <Txt variant="small" tone="textMuted" numberOfLines={1}>
                    {subtitle(item)}
                  </Txt>
                )}
              </View>
              {item.favourite && (
                <Ionicons
                  name="star"
                  size={16}
                  color={colors.link}
                  accessibilityLabel="Favourite"
                />
              )}
            </Pressable>
            {item.kind !== "note" && (
              <IconButton
                icon="copy-outline"
                label={`Copy ${item.title} ${item.kind === "card" ? "number" : "password"}`}
                color={colors.link}
                onPress={() => copy(item)}
              />
            )}
          </View>
        )}
        ListEmptyComponent={
          entries === null && !failed ? undefined : (
            <View style={styles.empty}>
              <Txt variant="heading">
                {failed
                  ? "Your vault couldn't be opened"
                  : all.length
                    ? "Nothing matches"
                    : "Nothing here yet"}
              </Txt>
              <Txt tone="textMuted">
                {failed
                  ? "Your logins are still stored on this phone. Try loading them again."
                  : all.length
                    ? "Check the spelling, or look in All."
                    : "Add your first login, or import them from another app in Settings."}
              </Txt>
              {(failed || !all.length) && (
                <Button
                  label={failed ? "Try again" : "Add a login"}
                  onPress={failed ? reload : () => router.push("/login/edit")}
                  style={styles.emptyAction}
                />
              )}
            </View>
          )
        }
      />

      {/* Search and add stay within reach of a thumb */}
      {all.length > 0 && (
        <View
          style={[
            styles.dock,
            {
              borderTopColor: colors.line,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View style={[styles.search, { backgroundColor: colors.sunken }]}>
            <Ionicons name="search" size={20} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search"
              accessibilityLabel="Search your vault"
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.link}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.text }]}
            />
            {!!query && (
              <IconButton
                icon="close"
                label="Clear search"
                color={colors.textMuted}
                onPress={() => setQuery("")}
              />
            )}
          </View>
          <IconButton
            icon="add"
            label="Add"
            color={colors.onAccent}
            onPress={() => router.push("/login/edit")}
            style={[styles.add, { backgroundColor: colors.accent }]}
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: GUTTER,
    paddingRight: 14,
    paddingBottom: 12,
  },
  filters: { flexGrow: 0 },
  filtersContent: { paddingHorizontal: GUTTER, gap: 8, paddingBottom: 10 },
  filter: {
    height: 38,
    borderRadius: 19,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  list: { paddingBottom: 24, flexGrow: 1 },
  row: { flexDirection: "row", alignItems: "center", paddingRight: 14 },
  rowMain: {
    flex: 1,
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: GUTTER,
    paddingRight: 8,
    gap: 16,
  },
  rowText: { flex: 1, minWidth: 0 },
  empty: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: GUTTER,
    paddingBottom: 60,
    gap: 6,
  },
  emptyAction: { alignSelf: "flex-start", marginTop: 16 },
  dock: {
    flexDirection: "row",
    gap: 12,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  search: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 18,
    paddingRight: 4,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    paddingHorizontal: 10,
    fontFamily: Fonts.regular,
    fontSize: 18,
  },
  add: { width: 52, height: 52, borderRadius: 26 },
});
