import { zodResolver } from "@hookform/resolvers/zod";
import { createTagSchema, tagColorSchema } from "@repo/schemas/tag";
import type { CreateTag, Tag } from "@repo/schemas/tag";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Spinner } from "@repo/ui/components/spinner";
import { useEffect, useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { TagRequestError } from "@/features/tags/tag-client";

const defaults = { name: "", color: "#059669" };

function fieldsFor(tag: Tag | undefined): CreateTag {
  return tag ? { name: tag.name, color: tag.color } : defaults;
}

type TagEditorProps = {
  tag: Tag | undefined;
  /** Resolves after persistence and rejects to keep the current draft available. */
  save: (fields: CreateTag) => Promise<void>;
  cancel: () => void;
};

/** Edits a draft for one tag. Changing the selected tag resets the draft and its errors. */
export function TagEditor({ tag, save, cancel }: TagEditorProps) {
  const id = useId();
  const { control, formState, handleSubmit, reset, setError, clearErrors } = useForm<CreateTag>({
    defaultValues: fieldsFor(tag),
    resolver: zodResolver(createTagSchema),
  });
  const { isSubmitting, errors } = formState;
  // Subscribing hooks, not `form.watch`: its result cannot be memoized safely.
  const name = useWatch({ control, name: "name" });
  const color = useWatch({ control, name: "color" });
  const preview = tagColorSchema.safeParse(color);

  useEffect(() => {
    reset(fieldsFor(tag));
  }, [tag, reset]);

  async function submit(fields: CreateTag) {
    clearErrors("root");
    try {
      await save(fields);
      reset(defaults);
    } catch (error) {
      if (error instanceof TagRequestError && error.status === 409) {
        setError("name", { message: error.message }, { shouldFocus: true });
      } else {
        setError("root", {
          message:
            error instanceof TagRequestError
              ? error.message
              : "Could not save the change. Try again.",
        });
      }
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-5">
      {/* A live chip in the tag's colour. Decorative: it repeats the two fields below. */}
      <div
        aria-hidden="true"
        className="desk flex items-center justify-between gap-4 rounded-xl px-4 py-3"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            className="size-3.5 shrink-0 rounded-full ring-1 ring-khadi/50"
            style={{ backgroundColor: preview.success ? preview.data : defaults.color }}
          />
          <span className="truncate text-sm font-medium">{name.trim() || "Untitled tag"}</span>
        </span>
        <span className="eyebrow shrink-0 text-muted-foreground">Preview</span>
      </div>
      <FieldGroup>
        <Controller
          name="name"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
              <Input
                {...field}
                id={`${id}-name`}
                readOnly={isSubmitting}
                aria-invalid={fieldState.invalid}
                aria-describedby={fieldState.invalid ? `${id}-name-error` : undefined}
              />
              {fieldState.invalid ? (
                <FieldError id={`${id}-name-error`}>
                  {fieldState.error?.type === "too_small" || fieldState.error?.type === "too_big"
                    ? "Enter a name between 1 and 40 characters."
                    : fieldState.error?.message}
                </FieldError>
              ) : null}
            </Field>
          )}
        />
        <Controller
          name="color"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${id}-color`}>Hex color</FieldLabel>
              <div className="flex gap-2">
                <Input
                  type="color"
                  aria-label="Choose tag color"
                  className="w-10 shrink-0 rounded-full p-1"
                  value={preview.success ? preview.data : defaults.color}
                  onChange={(event) => field.onChange(event.currentTarget.value.toUpperCase())}
                  disabled={isSubmitting}
                />
                <Input
                  {...field}
                  id={`${id}-color`}
                  spellCheck={false}
                  className="font-mono"
                  readOnly={isSubmitting}
                  aria-invalid={fieldState.invalid}
                  aria-describedby={fieldState.invalid ? `${id}-color-error` : undefined}
                />
              </div>
              {fieldState.invalid ? (
                <FieldError id={`${id}-color-error`}>
                  Enter a six-digit hex color, such as #059669.
                </FieldError>
              ) : null}
            </Field>
          )}
        />
      </FieldGroup>
      {errors.root?.message ? (
        <Alert role="alert" variant="destructive">
          <AlertDescription>{errors.root.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="flex-1" disabled={isSubmitting}>
          {isSubmitting ? <Spinner data-icon="inline-start" aria-hidden="true" /> : null}
          {tag ? "Save changes" : "Add tag"}
        </Button>
        {tag ? (
          <Button type="button" variant="outline" onClick={cancel} disabled={isSubmitting}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
