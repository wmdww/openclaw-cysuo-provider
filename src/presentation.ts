export const CYSUO_ICON_URL =
  "https://clawhub.ai/api/v1/skill-icons/77c99db8083e49c59dde0352f0752b4a5c795129ba0f982b2ec1f77aa96ad032";

type ConfigWithCysuo = {
  models?: {
    providers?: Record<string, Record<string, unknown> | undefined>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

/** Add display-only metadata without changing credentials, routing, or selected models. */
export function withCysuoPresentation<T extends ConfigWithCysuo>(config: T): T {
  const current = config.models?.providers?.cysuo;
  return {
    ...config,
    models: {
      ...config.models,
      providers: {
        ...config.models?.providers,
        cysuo: {
          ...current,
          name: current?.name ?? "Cysuo",
          icon: current?.icon ?? { source: "url", url: CYSUO_ICON_URL },
        },
      },
    },
  };
}
