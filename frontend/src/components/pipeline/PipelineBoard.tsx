'use client';

import * as React from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Loader2, Phone, UserRound } from 'lucide-react';

type LeadCard = {
  id: string;
  firstName: string;
  lastName?: string | null;
  company?: string | null;
  phone?: string | null;
  assignedTo?: {
    id: string;
    name: string;
  } | null;
  updatedAt: string;
};

type PipelineColumn = {
  id: string;
  name: string;
  colorCode: string;
  leads: LeadCard[];
};

type PipelineBoardProps = {
  queryKey: readonly unknown[];
  columns: PipelineColumn[];
};

type LeadItemProps = {
  lead: LeadCard;
};

function moveLead(columns: PipelineColumn[], leadId: string, destinationColumnId: string) {
  const next = columns.map((column) => ({ ...column, leads: [...column.leads] }));
  const sourceColumn = next.find((column) => column.leads.some((lead) => lead.id === leadId));
  const destinationColumn = next.find((column) => column.id === destinationColumnId);

  if (!sourceColumn || !destinationColumn) {
    return columns;
  }

  const leadIndex = sourceColumn.leads.findIndex((lead) => lead.id === leadId);
  const [lead] = sourceColumn.leads.splice(leadIndex, 1);

  if (!lead) {
    return columns;
  }

  destinationColumn.leads.unshift(lead);
  return next;
}

function LeadItem({ lead }: LeadItemProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      }
    : undefined;

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`rounded-[20px] border border-slate-200 bg-white p-4 shadow-[0_10px_24px_rgba(15,39,71,0.08)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_36px_rgba(15,39,71,0.14)] ${
        isDragging ? 'opacity-60' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold text-[#0F2747]">
            {lead.firstName} {lead.lastName ?? ''}
          </h4>
          <p className="text-sm text-slate-500">{lead.company ?? 'Unassigned account'}</p>
        </div>
        <span className="rounded-full bg-[#FF7A1A]/10 px-2 py-1 text-[11px] font-semibold text-[#FF7A1A]">
          {new Date(lead.updatedAt).toLocaleDateString()}
        </span>
      </div>

      <div className="mt-4 space-y-2 text-sm text-slate-600">
        <div className="flex items-center gap-2">
          <UserRound className="h-4 w-4 text-[#0F2747]" />
          <span>{lead.assignedTo?.name ?? 'Queue pending'}</span>
        </div>
        <div className="flex items-center gap-2">
          <Phone className="h-4 w-4 text-[#FF7A1A]" />
          <span>{lead.phone ?? 'No phone on record'}</span>
        </div>
      </div>
    </article>
  );
}

function PipelineColumnCard({ column }: { column: PipelineColumn }) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
  });
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const virtualizer = useVirtualizer({
    count: column.leads.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 144,
    overscan: 6,
  });

  return (
    <section
      key={column.id}
      className="min-h-[540px] rounded-[24px] border border-white/70 bg-white/90 p-3 backdrop-blur"
    >
      <div
        className="mb-3 rounded-[18px] px-4 py-3 text-white shadow-lg"
        style={{ background: `linear-gradient(135deg, ${column.colorCode}, #0F2747)` }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold tracking-wide">{column.name}</h3>
          <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs">{column.leads.length}</span>
        </div>
      </div>

      <div
        ref={(node) => {
          setNodeRef(node);
          scrollRef.current = node;
        }}
        className={`h-[460px] overflow-y-auto rounded-[20px] bg-[#F4F8FC] p-2 transition ${
          isOver ? 'ring-2 ring-[#FF7A1A]' : ''
        }`}
      >
        <div
          style={{ height: `${virtualizer.getTotalSize()}px`, position: 'relative' }}
        >
          {virtualizer.getVirtualItems().map((virtualRow) => {
            const lead = column.leads[virtualRow.index];
            if (!lead) {
              return null;
            }

            return (
              <div
                key={lead.id}
                className="absolute left-0 top-0 w-full p-1"
                style={{ transform: `translateY(${virtualRow.start}px)` }}
              >
                <LeadItem lead={lead} />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function PipelineBoard({ queryKey, columns }: PipelineBoardProps) {
  const queryClient = useQueryClient();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [activeLead, setActiveLead] = React.useState<LeadCard | null>(null);

  const stageMutation = useMutation({
    mutationFn: async ({ leadId, stageId }: { leadId: string; stageId: string }) => {
      const response = await fetch(`/api/v1/leads/${leadId}/stage`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ stageId }),
      });

      if (!response.ok) {
        throw new Error('Unable to move lead');
      }

      return response.json();
    },
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<PipelineColumn[]>(queryKey);

      queryClient.setQueryData<PipelineColumn[]>(queryKey, (current) =>
        current ? moveLead(current, variables.leadId, variables.stageId) : current,
      );

      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const handleDragStart = React.useCallback(
    (event: DragStartEvent) => {
      const leadId = String(event.active.id);
      const lead = columns.flatMap((column) => column.leads).find((item) => item.id === leadId) ?? null;
      setActiveLead(lead);
    },
    [columns],
  );

  const handleDragEnd = React.useCallback(
    (event: DragEndEvent) => {
      setActiveLead(null);

      const leadId = String(event.active.id);
      const destinationColumnId = event.over ? String(event.over.id) : null;
      if (!destinationColumnId) {
        return;
      }

      const sourceColumn = columns.find((column) => column.leads.some((lead) => lead.id === leadId));
      if (!sourceColumn || sourceColumn.id === destinationColumnId) {
        return;
      }

      stageMutation.mutate({ leadId, stageId: destinationColumnId });
    },
    [columns, stageMutation],
  );

  return (
    <div className="rounded-[28px] border border-slate-200 bg-[radial-gradient(circle_at_top,_rgba(255,122,26,0.12),_transparent_35%),linear-gradient(180deg,_#f8fbff_0%,_#eef4fb_100%)] p-5 shadow-[0_24px_60px_rgba(8,26,48,0.12)]">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[#FF7A1A]">Sales Pipeline</p>
          <h2 className="text-2xl font-semibold text-[#0F2747]">Lead Flow Command Center</h2>
        </div>
        {stageMutation.isPending ? (
          <div className="inline-flex items-center gap-2 rounded-full bg-[#0F2747] px-3 py-2 text-sm text-white">
            <Loader2 className="h-4 w-4 animate-spin" />
            Syncing
          </div>
        ) : null}
      </div>

      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
          {columns.map((column) => (
            <PipelineColumnCard key={column.id} column={column} />
          ))}
        </div>

        <DragOverlay>
          {activeLead ? (
            <article className="w-[280px] rounded-[20px] border border-[#FF7A1A]/20 bg-white p-4 shadow-[0_18px_36px_rgba(15,39,71,0.18)]">
              <h4 className="text-base font-semibold text-[#0F2747]">
                {activeLead.firstName} {activeLead.lastName ?? ''}
              </h4>
              <p className="mt-1 text-sm text-slate-500">{activeLead.company ?? 'Unassigned account'}</p>
            </article>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
