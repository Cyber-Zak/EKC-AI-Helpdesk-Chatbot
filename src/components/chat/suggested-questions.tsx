"use client";

import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  SUGGESTED_QUESTIONS,
  type SuggestedQuestion,
} from "@/lib/chat-types";

export interface SuggestedQuestionsProps {
  onSelect: (prompt: string) => void;
  questions?: SuggestedQuestion[];
  disabled?: boolean;
}

export function SuggestedQuestions({
  onSelect,
  questions = SUGGESTED_QUESTIONS,
  disabled = false,
}: SuggestedQuestionsProps) {
  return (
    <section
      aria-labelledby="suggested-questions-heading"
      className="mx-auto flex w-full max-w-2xl flex-col items-center px-1 py-6 text-center sm:py-10"
    >
      <div className="mb-4 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-border">
        <Image
          src="/ekc-logo.png"
          alt="Eranad Knowledge City Technical Campus"
          width={180}
          height={180}
          priority
          className="h-14 w-auto object-contain sm:h-16"
        />
      </div>

      <h1
        id="suggested-questions-heading"
        className="text-balance text-xl font-bold tracking-tight text-foreground sm:text-2xl"
      >
        EKC AI Helpdesk
      </h1>
      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
        Ask about admissions, courses, KTU academics, campus facilities, or placements at Eranad Knowledge City Technical Campus, Manjeri.
      </p>

      <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
        <span className="h-2 w-2 rounded-full bg-ekc-green" aria-hidden="true" />
        Answers grounded in verified EKCTC documents
      </div>

      <div className="mt-6 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
        {questions.map((item) => (
          <Card key={item.id} className="overflow-hidden border-border/80 transition-colors hover:border-primary/60 hover:bg-accent/40">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelect(item.prompt)}
              className="flex w-full items-start justify-between gap-3 p-3.5 text-left disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  {item.label}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {item.description}
                </span>
              </span>
              <ArrowUpRight
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
            </button>
          </Card>
        ))}
      </div>
    </section>
  );
}
