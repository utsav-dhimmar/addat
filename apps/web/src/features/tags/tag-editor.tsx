import { zodResolver } from "@hookform/resolvers/zod";
import { createTagSchema, tagColorSchema } from "@repo/schemas/tag";
import type { CreateTag, Tag } from "@repo/schemas/tag";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { useEffect, useId } from "react";
import { Controller, useForm } from "react-hook-form";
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
    <form noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
      <FieldGroup className="sm:grid sm:grid-cols-[minmax(0,1fr)_11rem] lg:flex">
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
          render={({ field, fieldState }) => {
            const color = tagColorSchema.safeParse(field.value);
            return (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${id}-color`}>Hex color</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    type="color"
                    aria-label="Choose tag color"
                    className="w-10 shrink-0 p-1"
                    value={color.success ? color.data : defaults.color}
                    onChange={(event) => field.onChange(event.currentTarget.value.toUpperCase())}
                    disabled={isSubmitting}
                  />
                  <Input
                    {...field}
                    id={`${id}-color`}
                    spellCheck={false}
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
            );
          }}
        />
      </FieldGroup>
      {errors.root?.message ? (
        <Alert role="alert" variant="destructive">
          <AlertDescription>{errors.root.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting}>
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
