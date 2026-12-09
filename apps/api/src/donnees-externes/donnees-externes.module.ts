import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { DonneesExternesController } from "./donnees-externes.controller";
import { ImportsService } from "./imports.service";
import { ApiMonitoringService } from "./api-monitoring.service";
import { EchecsSourcesService } from "./echecs-sources.service";
import { SitesTemoinsService } from "./sites-temoins.service";
import { EnrichissementModule } from "../enrichissement/enrichissement.module";

@Module({
  imports: [HttpModule.register({ timeout: 5000 }), EnrichissementModule],
  controllers: [DonneesExternesController],
  providers: [ImportsService, ApiMonitoringService, EchecsSourcesService, SitesTemoinsService],
})
export class DonneesExternesModule {}
