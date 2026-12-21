import { Moon } from "@/components/moon";
import { useToast } from "@/components/toast";
import { Button, IconButton, Txt } from "@/components/ui";
import { Fonts, GUTTER, useColors } from "@/constants/theme";
import { useAuth } from "@/contexts/auth-context";
import { useVault } from "@/contexts/vault-context";
import type { PasswordEntry } from "@/types/password";
import { CLIPBOARD_CLEAR_SECONDS, copySecret } from "@/utils/clipboard";
import { passwordStrength } from "@/utils/strength";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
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
const WEAK = "Weak";

const isWeak = (entry: PasswordEntry) =>
  passwordStrength(entry.password).label === "Weak";

/** All, then Weak if there are any, then the user's own categories */
const filtersFor = (entries: PasswordEntry[]): string[] => {
  const categories = new Set(
    entries.map((e) => e.category?.trim() ?? "").filter(Boolean),
  );
  categories.delete(ALL);
  categories.delete(WEAK);
  return [ALL, ...(entries.some(isWeak) ? [WEAK] : []), ...[...categories].sort()];
};

export default function VaultScreen() {
  const { logout } = useAuth();
  const { entries, failed, reload } = useVault();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(ALL);

  const all = entries ?? [];
  const filters = filtersFor(all);
  // The chosen filter disappears when its last login does
  const active = filters.includes(filter) ? filter : ALL;
  const q = query.trim().toLowerCase();
  const shown = all.filter(
    (e) =>
      (active === ALL ||
        (active === WEAK ? isWeak(e) : e.category?.trim() === active)) &&
      (!q ||
        [e.title, e.username, e.website].some((text) =>
          text?.toLowerCase().includes(q),
        )),
  );

  const copy = async (entry: PasswordEntry) => {
    await copySecret(entry.password);
    toast(
      `${entry.title} password copied for ${CLIPBOARD_CLEAR_SECONDS} seconds`,
    );
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Txt variant="title" accessibilityRole="header" style={styles.fill}>
          {all.length === 0
            ? "Vault"
            : `${shown.length} ${shown.length === 1 ? "login" : "logins"}`}
        </Txt>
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
          {filters.map((name) => {
            const on = name === active;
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
                router.push({ pathname: "/login/[id]", params: { id: item.id } })
              }
              style={({ pressed }) => [
                styles.rowMain,
                { opacity: pressed ? 0.55 : 1 },
              ]}
            >
              <Moon password={item.password} size={34} />
              <View style={styles.rowText}>
                <Txt variant="item" numberOfLines={1}>
                  {item.title}
                </Txt>
                {!!(item.username || item.website) && (
                  <Txt variant="small" tone="textMuted" numberOfLines={1}>
                    {item.username || item.website}
                  </Txt>
                )}
              </View>
            </Pressable>
            <IconButton
              icon="copy-outline"
              label={`Copy ${item.title} password`}
              color={colors.link}
              onPress={() => copy(item)}
            />
          </View>
        )}
        ListEmptyComponent={
          entries === null && !failed ? undefined : (
            <View style={styles.empty}>
              <Txt variant="heading">
                {failed
                  ? "Your vault couldn't be opened"
                  : all.length
                    ? "No matching logins"
                    : "Nothing here yet"}
              </Txt>
              <Txt tone="textMuted">
                {failed
                  ? "Your logins are still stored on this phone. Try loading them again."
                  : all.length
                    ? "Check the spelling, or look in All."
                    : "Add your first login, or bring in a backup from Settings."}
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
              accessibilityLabel="Search your logins"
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
            label="Add a login"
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
