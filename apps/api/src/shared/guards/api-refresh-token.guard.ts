import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { timingSafeEqual } from "crypto";
import { getAppConfig } from "../../config";
import { isDevelopment } from "../utils";

// Jeton partagé des tâches planifiées GitHub Actions (`X-Refresh-Token` = `API_REFRESH_TOKEN`) :
// monitoring des APIs externes (`api-monitoring.yml`) et purge des identifiants visiteurs
// (`purge-identifiants-visiteurs.yml`, ADR-0057). Sans jeton serveur : refus, sauf en développement.
@Injectable()
export class ApiRefreshTokenGuard implements CanActivate {
  private readonly logger = new Logger(ApiRefreshTokenGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const expectedToken = getAppConfig().scripts.apiRefreshToken;
    const providedToken = request.headers["x-refresh-token"];

    if (!expectedToken) {
      if (isDevelopment()) {
        this.logger.warn(
          "API_REFRESH_TOKEN non définie — bypass autorisé en mode développement uniquement",
        );
        return true;
      }
      this.logger.error("API_REFRESH_TOKEN non définie côté serveur — requête refusée");
      throw new UnauthorizedException("Authentification non configurée");
    }

    if (typeof providedToken !== "string" || !jetonsIdentiques(providedToken, expectedToken)) {
      throw new UnauthorizedException("Jeton invalide");
    }

    return true;
  }
}

// Comparaison en temps constant : une égalité `!==` s'arrête au premier octet différent et
// laisse mesurer, caractère par caractère, la longueur puis le contenu du jeton attendu.
function jetonsIdentiques(fourni: string, attendu: string): boolean {
  const a = Buffer.from(fourni, "utf8");
  const b = Buffer.from(attendu, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}
