import { useKeepAwake } from "expo-keep-awake";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppRecipe } from "@/lib/app-api-types";
import {
  detectMode,
  formatAmount,
  formatSubstitute,
  needsWeight,
  type UnitMode,
} from "@/lib/ingredient-display";
import { formatQuantity } from "@/lib/quantity";
import { formatStepIngredient, matchStepIngredients } from "@/lib/step-ingredients";
import { Button, Cover, ErrorText, Label, OfflineNote, Placeholder, Segments } from "~/components/ui";
import { errorMessage, request } from "~/lib/api";
import { useSession } from "~/lib/session";
import { useApi } from "~/lib/use-api";
import { mono, serif, useColors } from "~/theme";

const PRESETS = [0.5, 1, 1.5, 2, 3];
const UNITS: { value: UnitMode; label: string }[] = [
  { value: "grams", label: "Grams" },
  { value: "volume", label: "Volume" },
];

export default function RecipeScreen() {
  const insets = useSafeAreaInsets();
  const { recipeId } = useLocalSearchParams<{ recipeId: string }>();
  const { data, error, offline, refreshing, refresh } = useApi<AppRecipe>(
    `recipes/${encodeURIComponent(recipeId)}`,
  );
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {!data ? (
        <Placeholder error={error} onRetry={refresh} />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 32 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        >
          {offline && error && <OfflineNote message={error} />}
          <Recipe recipe={data} onChanged={refresh} />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

function Recipe({ recipe, onChanged }: { recipe: AppRecipe; onChanged: () => void }) {
  useKeepAwake(); // so the screen doesn't lock while cooking
  const c = useColors();
  const router = useRouter();
  const { ingredients, instructions } = recipe;
  const nativeMode = useMemo(() => detectMode(ingredients), [ingredients]);
  const stepIngredients = useMemo(
    () => matchStepIngredients(instructions, ingredients),
    [instructions, ingredients],
  );
  const [factor, setFactor] = useState(1);
  const [scaleText, setScaleText] = useState("1");
  const [chosenMode, setChosenMode] = useState<UnitMode | null>(null);
  const mode = chosenMode ?? nativeMode;

  function choosePreset(preset: number) {
    setFactor(preset);
    setScaleText(String(preset));
  }

  function changeScaleText(text: string) {
    setScaleText(text);
    const value = Number(text.replace(",", ".")); // some keyboards type a decimal comma
    if (Number.isFinite(value) && value > 0) setFactor(value);
  }

  const servings =
    recipe.servings != null
      ? `~${Math.round(recipe.servings * factor)}`
      : null;
  const facts = [
    ["Prep", recipe.prepTime],
    ["Cook", recipe.cookTime],
    ["Total", recipe.totalTime],
    servings ? ["Serves", servings] : ["Makes", recipe.servingsText],
  ].filter((f): f is [string, string] => Boolean(f[1]));

  return (
    <>
      {recipe.imageUrl && (
        <Cover uri={recipe.imageUrl} name={recipe.title} style={styles.photo} />
      )}
      <View style={{ gap: 6 }}>
        <Text
          accessibilityRole="link"
          onPress={() =>
            router.dismissTo({ pathname: "/books/[bookId]", params: { bookId: recipe.book.id } })
          }
          style={{ color: c.accent, fontSize: 15, paddingVertical: 4 }}
        >
          {recipe.book.name}
        </Text>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>
          {recipe.title}
        </Text>
      </View>
      <View style={[styles.facts, { borderColor: c.ink }]}>
        {facts.map(([label, value]) => (
          <Text key={label} style={{ color: c.muted, fontSize: 15 }}>
            <Text style={{ color: c.ink, fontWeight: "700" }}>{label}</Text> {value}
          </Text>
        ))}
        {recipe.sourceUrl && (
          <Text
            accessibilityRole="link"
            onPress={() => WebBrowser.openBrowserAsync(recipe.sourceUrl!)}
            style={{ color: c.accent, fontSize: 15 }}
          >
            {recipe.modified ? "Modified from original" : "Source"} ↗
          </Text>
        )}
      </View>

      <View style={{ gap: 12 }}>
        <Setting label="Scale">
          <Segments
            label="Scale"
            options={PRESETS.map((p) => ({ value: p, label: `${formatQuantity(p)}×` }))}
            value={factor}
            onChange={choosePreset}
          />
          <View style={styles.custom}>
            <Text style={{ color: c.muted, fontSize: 15 }}>Custom ×</Text>
            <TextInput
              accessibilityLabel="Custom scale"
              value={scaleText}
              onChangeText={changeScaleText}
              // Left empty or at 0, it goes back to the scale in use.
              onBlur={() => setScaleText(String(factor))}
              inputMode="decimal"
              selectTextOnFocus
              style={[
                styles.customInput,
                { color: c.ink, borderColor: c.line, backgroundColor: c.surface },
              ]}
            />
          </View>
        </Setting>
        <Setting label="Units">
          <Segments label="Units" options={UNITS} value={mode} onChange={setChosenMode} />
        </Setting>
      </View>

      <View>
        <Label>Ingredients</Label>
        {ingredients.map((ing, i) => (
          <IngredientRow
            key={ing.id}
            ing={ing}
            factor={factor}
            mode={mode}
            last={i === ingredients.length - 1}
            onChanged={onChanged}
          />
        ))}
      </View>

      <View style={{ gap: 16 }}>
        <Label>Method</Label>
        {instructions.length === 0 && (
          <Text style={{ color: c.muted, fontSize: 16 }}>No steps were found for this recipe.</Text>
        )}
        {instructions.map((step, i) => (
          <View key={i} style={styles.step}>
            <Text style={[styles.stepNumber, { color: c.hot }]}>{i + 1}.</Text>
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={[styles.body, { color: c.ink }]}>{step}</Text>
              {stepIngredients[i].length > 0 && (
                <View
                  accessibilityLabel={`Amounts for step ${i + 1}`}
                  style={[styles.stepAmounts, { borderColor: c.line }]}
                >
                  {stepIngredients[i].map((s, j) => (
                    <Text key={j} style={{ color: c.muted, fontSize: 15 }}>
                      {formatStepIngredient(s, ingredients, factor, mode)}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          </View>
        ))}
      </View>

      {recipe.notes && (
        <View style={[styles.notes, { borderColor: c.ink }]}>
          <Label>Notes</Label>
          <Text style={[styles.body, { color: c.ink }]}>{recipe.notes}</Text>
        </View>
      )}
    </>
  );
}

function Setting({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.setting}>
      <View style={styles.settingLabel}>
        <Label>{label}</Label>
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

function IngredientRow({
  ing,
  factor,
  mode,
  last,
  onChanged,
}: {
  ing: AppRecipe["ingredients"][number];
  factor: number;
  mode: UnitMode;
  last: boolean;
  onChanged: () => void;
}) {
  const c = useColors();
  const [adding, setAdding] = useState(false);
  const substitute = formatSubstitute(ing, factor, mode);
  const name = ing.name ?? ing.raw;
  const canSetWeight = needsWeight(ing, mode);
  return (
    <View
      style={[styles.ingredient, { borderColor: c.line, borderBottomWidth: last ? 0 : 1 }]}
    >
      <Text style={[styles.amount, { color: c.accent }]}>
        {formatAmount(ing, factor, mode) || "—"}
      </Text>
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={{ color: c.ink, fontSize: 16, lineHeight: 22 }}>
          {name}
          {ing.note && <Text style={{ color: c.muted }}>, {ing.note}</Text>}
          {substitute && ` ${substitute}`}
        </Text>
        {canSetWeight && !adding && (
          <Text
            accessibilityRole="button"
            onPress={() => setAdding(true)}
            style={{ color: c.accent, fontSize: 14, paddingVertical: 4 }}
          >
            Set weight
          </Text>
        )}
        {canSetWeight && adding && (
          <WeightForm
            name={name}
            onCancel={() => setAdding(false)}
            onSaved={() => {
              setAdding(false);
              onChanged();
            }}
          />
        )}
      </View>
    </View>
  );
}

/** Saves the person's own grams per cup, for ingredients the chart doesn't have. */
function WeightForm({
  name,
  onSaved,
  onCancel,
}: {
  name: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const c = useColors();
  const { session } = useSession();
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setPending(true);
    setError(null);
    try {
      // Some keyboards type a decimal comma.
      const gramsPerCup = Number(text.replace(",", "."));
      await request("weights", { token: session?.token, body: { name, gramsPerCup } });
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <TextInput
        accessibilityLabel={`Grams per cup of ${name}`}
        placeholder="Grams per cup"
        placeholderTextColor={c.muted}
        value={text}
        onChangeText={setText}
        inputMode="decimal"
        autoFocus
        style={[styles.weightInput, { color: c.ink, borderColor: c.line, backgroundColor: c.surface }]}
      />
      {error && <ErrorText>{error}</ErrorText>}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button title="Save" pending={pending} disabled={!text.trim()} onPress={save} />
        <Button title="Cancel" kind="secondary" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 24, width: "100%", maxWidth: 720, alignSelf: "center" },
  photo: { width: "100%", aspectRatio: 16 / 9, borderRadius: 16 },
  title: { fontFamily: serif, fontSize: 32, lineHeight: 38 },
  facts: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 16,
    rowGap: 6,
    borderBottomWidth: 2,
    paddingBottom: 14,
    marginTop: -12,
  },
  setting: { flexDirection: "row", gap: 8 },
  // As tall as the buttons beside it, so the label lines up with them.
  settingLabel: { width: 52, height: 46, justifyContent: "center" },
  custom: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  customInput: {
    width: 88,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  ingredient: { flexDirection: "row", gap: 12, paddingVertical: 12 },
  amount: { width: 104, fontFamily: mono, fontSize: 14, lineHeight: 22, fontWeight: "600" },
  step: { flexDirection: "row", gap: 10 },
  stepNumber: { fontFamily: serif, fontSize: 20, lineHeight: 26, minWidth: 24 },
  body: { fontFamily: serif, fontSize: 17, lineHeight: 26 },
  stepAmounts: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 16,
    rowGap: 2,
    borderLeftWidth: 2,
    paddingLeft: 12,
  },
  notes: { borderTopWidth: 2, paddingTop: 16, gap: 12 },
  weightInput: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
});
