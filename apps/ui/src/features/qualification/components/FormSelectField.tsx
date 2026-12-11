import React from "react";

export interface SelectOption<T = string> {
  value: T | "";
  label: string;
}

export interface FormFieldConfig<T = string> {
  id: string;
  name: string;
  label: string;
  required: boolean;
  section: "site" | "environnement" | "risques";
  options: SelectOption<T>[];
  hint?: string;
}

interface FormSelectFieldProps {
  /** Configuration du champ */
  field: FormFieldConfig<string>;
  /** Valeur actuelle */
  value: string;
  /** Callback de changement */
  onChange: (value: string) => void;
  /** Message d'erreur */
  error?: string;
  /** Contenu du tooltip */
  tooltip?: React.ReactNode;
  /** Mention discrète sous le champ (origine d'une valeur pré-remplie, par exemple) */
  mention?: string;
}

/**
 * Composant pour afficher un champ select de formulaire
 */
export const FormSelectField: React.FC<FormSelectFieldProps> = ({
  field,
  value,
  onChange,
  error,
  tooltip,
  mention,
}) => {
  const descriptions = [error && `${field.id}-error`, mention && `${field.id}-mention`]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="fr-col-12 fr-col-md-6">
      <div className={`fr-select-group ${error ? "fr-select-group--error" : ""}`}>
        <label className="fr-label" htmlFor={field.id}>
          <strong>{field.label}</strong>
          {field.hint && <span className="fr-hint-text">{field.hint}</span>}
          {tooltip && (
            <>
              <button
                aria-describedby={`${field.id}-tooltip`}
                type="button"
                className="fr-btn--tooltip fr-btn"
              ></button>
              <span className="fr-tooltip fr-placement" id={`${field.id}-tooltip`} role="tooltip">
                {tooltip}
              </span>
            </>
          )}
        </label>
        <select
          className={`fr-select ${error ? "fr-select--error" : ""}`}
          id={field.id}
          name={field.name}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={descriptions || undefined}
        >
          {field.options.map((option) => (
            <option key={option.value || "empty"} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {error && (
          <p className="fr-error-text" id={`${field.id}-error`}>
            {error}
          </p>
        )}
        {mention && (
          <p className="fr-hint-text fr-mt-1v" id={`${field.id}-mention`}>
            {mention}
          </p>
        )}
      </div>
    </div>
  );
};
