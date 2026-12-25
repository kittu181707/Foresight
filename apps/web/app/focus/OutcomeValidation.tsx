"use client";

import { CheckCircle2 } from "lucide-react";
import ActualsForm from "./ActualsForm";
import { useFocus } from "./store";

export default function OutcomeValidation() {
  const { data, runId, actuals, saveActuals, actualsBusy, actualsError } = useFocus();

  return (
    <div className="fCard fValidationCard">
      <div className="fValidationHead">
        <div>
          <h2 className="fHeadingIcon fMb2">
            <CheckCircle2 size={20} className="fIconBlue" aria-hidden="true" />
            Outcome Validation
          </h2>
          <p className="fSectionText">
            Close the loop: record what actually happened after launch and check how the
            simulation&apos;s indicators compare with the real world.
          </p>
        </div>
      </div>

      <ActualsForm
        actuals={actuals}
        metrics={data.metrics}
        onSubmit={saveActuals}
        busy={actualsBusy}
        error={actualsError}
        disabled={!runId}
        disabledHint={
          !runId
            ? "Save this simulation to your workspace first, then record real-world outcomes here."
            : undefined
        }
      />
    </div>
  );
}
