"use client";

import useEmblaCarousel from "embla-carousel-react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type HTMLAttributes,
} from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CarouselApi = NonNullable<ReturnType<typeof useEmblaCarousel>[1]>;
type CarouselOptions = NonNullable<
  Parameters<typeof useEmblaCarousel>[0]
>;
type CarouselPlugins = NonNullable<
  Parameters<typeof useEmblaCarousel>[1]
>;
type CarouselOrientation = "horizontal" | "vertical";

type CarouselContextValue = {
  carouselRef: ReturnType<typeof useEmblaCarousel>[0];
  canScrollNext: boolean;
  canScrollPrev: boolean;
  orientation: CarouselOrientation;
  scrollNext: () => void;
  scrollPrev: () => void;
};

const CarouselContext = createContext<CarouselContextValue | null>(null);

function useCarousel() {
  const context = useContext(CarouselContext);
  if (!context) {
    throw new Error("Carousel controls must be used inside <Carousel>.");
  }
  return context;
}

interface CarouselProps extends HTMLAttributes<HTMLDivElement> {
  opts?: CarouselOptions;
  plugins?: CarouselPlugins;
  orientation?: CarouselOrientation;
  setApi?: (api: CarouselApi) => void;
}

function Carousel({
  className,
  children,
  opts,
  plugins,
  orientation = "horizontal",
  setApi,
  ...props
}: CarouselProps) {
  const [carouselRef, api] = useEmblaCarousel(
    {
      ...opts,
      axis: orientation === "horizontal" ? "x" : "y",
    },
    plugins,
  );
  const scrollPrev = useCallback(() => api?.scrollPrev(), [api]);
  const scrollNext = useCallback(() => api?.scrollNext(), [api]);
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!api) return () => {};

      api.on("select", onStoreChange);
      api.on("reInit", onStoreChange);

      return () => {
        api.off("select", onStoreChange);
        api.off("reInit", onStoreChange);
      };
    },
    [api],
  );
  const getScrollState = useCallback(
    () =>
      (api?.canScrollPrev() ? 1 : 0) |
      (api?.canScrollNext() ? 2 : 0),
    [api],
  );
  const scrollState = useSyncExternalStore(subscribe, getScrollState, () => 0);
  const canScrollPrev = (scrollState & 1) !== 0;
  const canScrollNext = (scrollState & 2) !== 0;

  useEffect(() => {
    if (api) setApi?.(api);
  }, [api, setApi]);

  const contextValue: CarouselContextValue = {
    carouselRef,
    canScrollNext,
    canScrollPrev,
    orientation,
    scrollNext,
    scrollPrev,
  };

  return (
    <CarouselContext.Provider value={contextValue}>
      <div
        aria-roledescription="carousel"
        className={cn("relative", className)}
        data-slot="carousel"
        role="region"
        {...props}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  );
}

function CarouselContent({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const { carouselRef, orientation } = useCarousel();

  return (
    <div className="overflow-hidden" data-slot="carousel-content-viewport" ref={carouselRef}>
      <div
        className={cn(
          "flex",
          orientation === "horizontal" ? "-ml-4" : "-mt-4 flex-col",
          className,
        )}
        data-slot="carousel-content"
        {...props}
      >
        {children}
      </div>
    </div>
  );
}

function CarouselItem({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const { orientation } = useCarousel();

  return (
    <div
      aria-roledescription="slide"
      className={cn(
        "min-w-0 shrink-0 grow-0 basis-full",
        orientation === "horizontal" ? "pl-4" : "pt-4",
        className,
      )}
      data-slot="carousel-item"
      role="group"
      {...props}
    />
  );
}

function CarouselPrevious({ className }: { className?: string }) {
  const { canScrollPrev, orientation, scrollPrev } = useCarousel();

  return (
    <Button
      aria-label="Previous slide"
      className={cn(
        "absolute z-10 size-8 rounded-full bg-background/90 text-foreground shadow-sm",
        orientation === "horizontal"
          ? "left-2 top-1/2 -translate-y-1/2"
          : "left-1/2 top-2 -translate-x-1/2",
        className,
      )}
      disabled={!canScrollPrev}
      onClick={scrollPrev}
      size="icon"
      type="button"
      variant="outline"
    >
      {orientation === "horizontal" ? (
        <ArrowLeft aria-hidden="true" />
      ) : (
        <ArrowUp aria-hidden="true" />
      )}
      <span className="sr-only">Previous slide</span>
    </Button>
  );
}

function CarouselNext({ className }: { className?: string }) {
  const { canScrollNext, orientation, scrollNext } = useCarousel();

  return (
    <Button
      aria-label="Next slide"
      className={cn(
        "absolute z-10 size-8 rounded-full bg-background/90 text-foreground shadow-sm",
        orientation === "horizontal"
          ? "right-2 top-1/2 -translate-y-1/2"
          : "bottom-2 left-1/2 -translate-x-1/2",
        className,
      )}
      disabled={!canScrollNext}
      onClick={scrollNext}
      size="icon"
      type="button"
      variant="outline"
    >
      {orientation === "horizontal" ? (
        <ArrowRight aria-hidden="true" />
      ) : (
        <ArrowDown aria-hidden="true" />
      )}
      <span className="sr-only">Next slide</span>
    </Button>
  );
}

export {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
};
