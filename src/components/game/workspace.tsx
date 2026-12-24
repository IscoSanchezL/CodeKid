"use client";

import { createContext, Fragment, useContext, useEffect, useRef, useState } from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ArrowDown, ChevronDown, ChevronRight, Flag, Play } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  addBlock,
  countBlocks,
  findBlock,
  insertAt,
  makeBlock,
  moveBlock,
  removeBlock,
  selfAndInnerIds,
  setParams,
  setTimes,
  isContainer,
} from "@/engine/program";
import type { Block, BlockType } from "@/engine/types";
import { BlockParams } from "./block-params";
import { cn } from "@/lib/utils";
import { BlockIcon, blockLabel } from "./program-editor";
import { useT, type TFn } from "@/i18n";

type Drag = {
  kind: "palette" | "block";
  type: BlockType;
  id?: string;
  forbidden: Set<string>;
};

type Ctx = {
  drag: Drag | null;
  editing: boolean;
  runningId: string | null;
  container: string | null;
  setContainer: (id: string | null) => void;
  onRemove: (id: string) => void;
  onTimes: (id: string, times: number) => void;
  onParam: (id: string, patch: Record<string, unknown>) => void;
  /** Con muchos bloques se achican para que el programa entero quepa en pantalla. */
  compact: boolean;
};
const WorkspaceCtx = createContext<Ctx | null>(null);
const useWs = () => {
  const c = useContext(WorkspaceCtx);
  if (!c) throw new Error("Falta el área de trabajo");
  return c;
};

/** Mientras se arrastra: lo que está bajo el puntero; si no hay nada, el hueco más cercano (con límite). */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  if (hits.length) return hits;
  const slots = args.droppableContainers.filter(
    (c) => c.data.current && "index" in c.data.current,
  );
  const near = closestCenter({ ...args, droppableContainers: slots });
  const limit = args.pointerCoordinates ? 90 : Infinity; // con el teclado no hay puntero
  return near.filter((c) => Number(c.data?.value ?? 0) < limit).slice(0, 1);
};

const a11y = (t: TFn) => ({
  screenReaderInstructions: { draggable: t("ws.drag.instructions") },
  announcements: {
    onDragStart: () => t("ws.drag.start"),
    onDragOver: () => t("ws.drag.over"),
    onDragEnd: () => t("ws.drag.end"),
    onDragCancel: () => t("ws.drag.cancel"),
  },
});

type Props = {
  allowed: BlockType[];
  program: Block[];
  onChange: (next: Block[]) => void;
  editing: boolean;
  runningId: string | null;
};

/** Paleta de bloques + programa del alumno, con arrastrar y soltar (ratón, dedo y teclado). */
export function Workspace({
  allowed,
  program,
  onChange,
  editing,
  runningId,
}: Props) {
  const t = useT();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [container, setContainer] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const total = countBlocks(program);
  const prevTotal = useRef(total);

  /** ¿Queda programa fuera de la vista, hacia abajo? */
  function measure() {
    const el = scroller.current;
    if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 24);
  }
  useEffect(() => {
    const el = scroller.current;
    // al añadir un bloque al final, el programa baja solo para que se vea lo último que pusiste
    if (el && total > prevTotal.current && container === null) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    prevTotal.current = total;
    measure();
  }, [total, container]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 8 },
    }),
    useSensor(KeyboardSensor),
  );

  function onDragStart(e: DragStartEvent) {
    const d = e.active.data.current as
      | { kind: "palette" | "block"; type: BlockType }
      | undefined;
    if (!d) return;
    const block =
      d.kind === "block" ? findBlock(program, String(e.active.id)) : null;
    setDrag({
      kind: d.kind,
      type: d.type,
      id: block?.id,
      forbidden: block ? selfAndInnerIds(block) : new Set(),
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const current = drag;
    setDrag(null);
    const over = e.over;
    if (!current || !over) return;

    if (over.id === "trash") {
      if (current.kind === "block" && current.id) {
        onChange(removeBlock(program, current.id));
        if (current.id === container) setContainer(null);
      }
      return;
    }
    const slot = over.data.current as
      | { containerId: string | null; index: number }
      | undefined;
    if (!slot) return;
    if (current.kind === "palette")
      onChange(
        insertAt(
          program,
          slot.containerId,
          slot.index,
          makeBlock(current.type),
        ),
      );
    else if (current.id)
      onChange(moveBlock(program, current.id, slot.containerId, slot.index));
  }

  const ctx: Ctx = {
    drag,
    editing,
    runningId,
    container,
    setContainer,
    onRemove: (id) => {
      if (id === container) setContainer(null);
      onChange(removeBlock(program, id));
    },
    onTimes: (id, n) => onChange(setTimes(program, id, n)),
    onParam: (id, patch) => onChange(setParams(program, id, patch)),
    compact: countBlocks(program) > 10,
  };

  return (
    <WorkspaceCtx.Provider value={ctx}>
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        accessibility={a11y(t)}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
      >
        <Palette
          allowed={allowed}
          onAdd={(t) => onChange(addBlock(program, container, makeBlock(t)))}
          used={countBlocks(program)}
        />

        <Card className="plank relative flex min-h-48 flex-col overflow-hidden p-0 max-lg:max-h-[62vh] lg:min-h-0 lg:flex-1">
          <h2 className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-4 font-bold">
            <span className="flex items-center gap-2">
              {t("ws.program")}
              {total > 0 && (
                <span className="rounded-full bg-[#0b1440]/15 px-2 py-0.5 text-xs font-extrabold tabular-nums">
                  {total}
                </span>
              )}
            </span>
            {program.length > 0 && editing && (
              <button
                type="button"
                className="rounded-lg px-2 py-1 text-sm font-semibold text-danger hover:bg-danger/10"
                onClick={() => {
                  onChange([]);
                  setContainer(null);
                }}
              >
                {t("ws.clear")}
              </button>
            )}
          </h2>
          <div ref={scroller} onScroll={measure} className="relative min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            <BlockList blocks={program} containerId={null} />
            {program.length > 0 && (
              <div aria-hidden className="mt-2 flex items-center gap-2 pl-1 text-xs font-bold text-[#0b1440]/55">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[#0b1440]/15"><Flag aria-hidden className="h-3.5 w-3.5" strokeWidth={2.6} /></span>
                <span className="h-px flex-1 bg-[#0b1440]/20" />
              </div>
            )}
          </div>
          {more && (
            <button
              type="button"
              onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })}
              className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#0b1440] px-4 py-1.5 text-xs font-extrabold text-white shadow-lg"
            >
              <ArrowDown aria-hidden className="mr-1 inline h-3.5 w-3.5" strokeWidth={3} />{t("ws.more")}
            </button>
          )}
        </Card>

        <DragOverlay dropAnimation={{ duration: 160 }}>
          {drag ? <Chip type={drag.type} floating /> : null}
        </DragOverlay>
      </DndContext>
    </WorkspaceCtx.Provider>
  );
}

function Chip({
  type,
  floating = false,
}: {
  type: BlockType;
  floating?: boolean;
}) {
  const l = blockLabel(type);
  const t = useT();
  return (
    <div
      className={cn(
        "flex items-center gap-2 block-chip rounded-xl px-3 py-2 font-semibold",
        l.color,
        floating &&
          "rotate-2 scale-105 cursor-grabbing shadow-[0_14px_28px_-8px_rgba(0,0,0,0.5)]",
      )}
    >
      <BlockIcon type={type} />
      {t(`block.${type}`)}
    </div>
  );
}

function Palette({
  allowed,
  onAdd,
  used,
}: {
  allowed: BlockType[];
  onAdd: (t: BlockType) => void;
  used: number;
}) {
  const { drag, editing } = useWs();
  const t = useT();
  const deleting = drag?.kind === "block";
  const { setNodeRef, isOver } = useDroppable({
    id: "trash",
    disabled: !deleting,
  });

  return (
    <Card
      className={cn(
        "shrink-0 p-4 transition-shadow",
        deleting && "ring-2 ring-danger/60",
        deleting && isOver && "bg-danger/10 ring-4 ring-danger",
      )}
    >
      <div ref={setNodeRef}>
        <h2 className="mb-1 flex items-center justify-between font-bold">
          {t("ws.blocks")}
          <span className="text-sm font-medium text-muted">{t("ws.used", { n: used })}</span>
        </h2>
        <p className="mb-3 text-xs text-muted">
          {deleting
            ? t("ws.trash")
            : t("ws.paletteHelp")}
        </p>
        <div className="flex flex-wrap gap-2">
          {allowed.map((t) => (
            <PaletteChip
              key={t}
              type={t}
              disabled={!editing}
              onAdd={() => onAdd(t)}
            />
          ))}
        </div>
      </div>
    </Card>
  );
}

function PaletteChip({
  type,
  disabled,
  onAdd,
}: {
  type: BlockType;
  disabled: boolean;
  onAdd: () => void;
}) {
  const { setNodeRef, listeners, attributes } = useDraggable({
    id: `palette:${type}`,
    data: { kind: "palette", type },
    disabled,
  });
  const l = blockLabel(type);
  const t = useT();
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      disabled={disabled}
      onClick={onAdd}
      className={cn(
        "flex touch-none select-none items-center gap-2 block-chip rounded-xl px-3 py-2 font-semibold transition-transform hover:scale-105 active:translate-y-0.5 disabled:opacity-40",
        !disabled && "cursor-grab",
        l.color,
      )}
    >
      <BlockIcon type={type} />
      {t(`block.${type}`)}
    </button>
  );
}

/** Hueco donde se puede soltar un bloque (entre dos bloques, al final o dentro de un «repetir»). */
function Slot({
  containerId,
  index,
  empty,
}: {
  containerId: string | null;
  index: number;
  empty?: string;
}) {
  const { drag, editing } = useWs();
  const blocked =
    drag?.kind === "block" &&
    containerId !== null &&
    drag.forbidden.has(containerId);
  const { setNodeRef, isOver } = useDroppable({
    id: `slot|${containerId ?? "root"}|${index}`,
    data: { containerId, index },
    disabled: !editing || blocked,
  });
  const live = !!drag && !blocked;

  return (
    <li
      ref={setNodeRef}
      aria-hidden
      className={cn(
        "flex list-none items-center justify-center rounded-lg text-center text-xs font-semibold transition-colors",
        empty ? "min-h-16 border-2 border-dashed p-3" : live ? "h-3" : "h-0",
        live && !empty && "border-2 border-dashed border-[#0b1440]/30",
        empty && !live && "border-[#0b1440]/35 text-[#0b1440]/70",
        live && "border-[#0b1440]/40",
        isOver && "border-brand bg-brand/30 text-[#0b1440]",
        isOver && !empty && "h-5",
      )}
    >
      {empty}
    </li>
  );
}

function BlockList({
  blocks,
  containerId,
}: {
  blocks: Block[];
  containerId: string | null;
}) {
  const t = useT();
  const empty =
    blocks.length === 0
      ? containerId === null
        ? t("ws.emptyRoot")
        : t("ws.emptyInner")
      : undefined;
  return (
    <ol className="flex flex-col">
      {blocks.map((b, i) => (
        <Fragment key={b.id}>
          <Slot containerId={containerId} index={i} />
          <BlockRow block={b} n={containerId === null ? i + 1 : undefined} first={i === 0 || isContainer(blocks[i - 1])} last={i === blocks.length - 1} />
        </Fragment>
      ))}
      <Slot containerId={containerId} index={blocks.length} empty={empty} />
    </ol>
  );
}

function BlockRow({ block, n, first, last }: { block: Block; n?: number; first: boolean; last: boolean }) {
  const ctx = useWs();
  const t = useT();
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: block.id,
    data: { kind: "block", type: block.type },
    disabled: !ctx.editing,
  });
  const l = blockLabel(block.type);
  const running = ctx.runningId === block.id;
  const box = useRef<HTMLLIElement | null>(null);
  const [folded, setFolded] = useState(false);
  const container = isContainer(block);
  const inside = container && !!ctx.runningId && !!findBlock(block.body, ctx.runningId);
  const open = !folded || !!ctx.drag || ctx.container === block.id || inside;

  // durante la ejecución, el bloque que corre se mantiene a la vista
  useEffect(() => {
    if (running) box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [running]);

  return (
    <li
      ref={(el) => {
        box.current = el;
        setNodeRef(el);
      }}
      data-spine={n !== undefined && !last ? "1" : undefined}
      data-done={running ? "1" : undefined}
      className={cn("prog-row flex list-none items-start gap-2 transition-opacity", isDragging && "opacity-30")}
    >
      {n !== undefined && (
        <span
          aria-hidden
          className={cn(
            "mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold tabular-nums transition-colors",
            running ? "bg-[#0b1440] text-white" : "bg-[#0b1440]/15 text-[#0b1440]/80",
          )}
        >
          {running ? <Play aria-hidden className="h-3.5 w-3.5 fill-current" /> : n}
        </span>
      )}
      <div className="min-w-0 flex-1">
      <div
        data-first={first || undefined}
        data-last={last || undefined}
        className={cn(
          "step-block flex items-center gap-2 block-chip rounded-xl px-3 font-semibold transition-all",
          ctx.compact ? "step-compact py-1 text-sm" : "py-2",
          l.color,
          container && "rounded-b-md",
          !last && !container && !ctx.drag && "rounded-b-md",
          !first && !ctx.drag && "rounded-t-md",
          running && "scale-[1.02] ring-4 ring-[#0b1440]/60 shadow-[0_0_18px_4px_rgba(255,255,255,0.65)]",
        )}
      >
        <span
          {...listeners}
          {...attributes}
          aria-label={t("ws.move", { name: t(`block.${block.type}`) })}
          className={cn(
            "flex flex-1 touch-none select-none items-center gap-2",
            ctx.editing && "cursor-grab",
          )}
        >
          <span aria-hidden className="text-lg leading-none opacity-60">
            ⠿
          </span>
          <BlockIcon type={block.type} />
          <span>{t(`block.${block.type}`)}</span>
        </span>

        <BlockParams
          block={block}
          disabled={!ctx.editing}
          onParam={(patch) => ctx.onParam(block.id, patch)}
        />
        {block.type === "repeat" && (
          <label className="flex items-center gap-1 text-sm">
            <select
              aria-label={t("ws.repeatTimes")}
              value={block.times}
              disabled={!ctx.editing}
              onChange={(e) => ctx.onTimes(block.id, Number(e.target.value))}
              className="rounded-lg bg-black/15 px-1 py-0.5"
            >
              {[2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            {t("ws.timesWord")}
          </label>
        )}
        {container && (
          <button
            type="button"
            aria-label={folded ? t("ws.unfold") : t("ws.fold")}
            aria-expanded={open}
            onClick={() => {
              if (open && ctx.container === block.id) ctx.setContainer(null);
              setFolded(open);
            }}
            className="grid h-7 w-7 place-items-center rounded-lg bg-black/15 text-xs hover:bg-black/30"
          >
            {open ? <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={3} /> : <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={3} />}
          </button>
        )}
        <button
          type="button"
          aria-label={t("ws.remove", { name: t(`block.${block.type}`) })}
          disabled={!ctx.editing}
          onClick={() => ctx.onRemove(block.id)}
          className="grid h-7 w-7 place-items-center rounded-lg bg-black/15 hover:bg-black/30 disabled:opacity-40"
        >
          ×
        </button>
      </div>

      {container && !open && (
        <button
          type="button"
          onClick={() => setFolded(false)}
          className={cn("mt-1 w-full rounded-b-xl px-3 py-1 text-left text-xs font-bold text-white/95", l.color)}
        >
          {t("ws.inside", { n: countBlocks(block.body) })}
        </button>
      )}
      {container && open && (
        <div className={cn("relative mt-0 flex rounded-b-xl rounded-tr-xl", l.color, ctx.container === block.id && "ring-2 ring-warn")}>
          {/* la «C» del bloque: el lomo de color envuelve lo que hay dentro */}
          <div className="w-3 shrink-0" aria-hidden />
          <div
            className={cn(
              "my-1 mb-2 mr-2 min-w-0 flex-1 rounded-lg p-2",
              ctx.container === block.id ? "bg-[#fff6d6]" : "bg-[#fff3c4]/90",
            )}
          >
            <button
              type="button"
              disabled={!ctx.editing}
              onClick={() => ctx.setContainer(ctx.container === block.id ? null : block.id)}
              className={cn(
                "mb-1 rounded-md px-2 py-0.5 text-xs font-bold",
                ctx.container === block.id ? "bg-warn text-[#0b1440]" : "bg-[#0b1440]/10 text-[#0b1440]/75 hover:bg-[#0b1440]/20",
              )}
            >
              {ctx.container === block.id ? t("ws.addInsideOn") : t("ws.addInside")}
            </button>
            <BlockList blocks={block.body} containerId={block.id} />
          </div>
        </div>
      )}
      </div>
    </li>
  );
}
