import { describe, it, expect, afterEach } from "vitest";
import { ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { resetAppConfig } from "../../config";
import { ApiRefreshTokenGuard } from "./api-refresh-token.guard";

function contexte(headers: Record<string, string> = {}): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as ExecutionContext;
}

describe("ApiRefreshTokenGuard", () => {
  const envInitial = { ...process.env };

  afterEach(() => {
    process.env = { ...envInitial };
    resetAppConfig();
  });

  function configurer(nodeEnv: string, jeton?: string): ApiRefreshTokenGuard {
    process.env.NODE_ENV = nodeEnv;
    if (jeton === undefined) {
      delete process.env.API_REFRESH_TOKEN;
    } else {
      process.env.API_REFRESH_TOKEN = jeton;
    }
    resetAppConfig();
    return new ApiRefreshTokenGuard();
  }

  it("accepte le bon jeton", () => {
    const guard = configurer("production", "secret-attendu");
    expect(guard.canActivate(contexte({ "x-refresh-token": "secret-attendu" }))).toBe(true);
  });

  it("refuse un jeton absent ou différent", () => {
    const guard = configurer("production", "secret-attendu");
    expect(() => guard.canActivate(contexte())).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(contexte({ "x-refresh-token": "secret-autre!" }))).toThrow(
      UnauthorizedException,
    );
  });

  it("refuse tout hors développement si le jeton serveur manque", () => {
    const guard = configurer("production");
    expect(() => guard.canActivate(contexte({ "x-refresh-token": "x" }))).toThrow(
      UnauthorizedException,
    );
  });

  it("laisse passer en développement si le jeton serveur manque", () => {
    const guard = configurer("development");
    expect(guard.canActivate(contexte())).toBe(true);
  });
});
