// Logique métier partagée, sans Next.js.
export {
  getCell,
  getControlPlane,
  getPublicStorageUrl,
  getCellConfig,
  createCells,
  cellsConfigFromEnv,
  CellsError,
} from "./cells";
export type { ChurchRef, Cells, CellsConfig, DbConfig, Env } from "./cells";
export {
  getCommunityByHost,
  createCommunityResolver,
  setSharedCommunityCache,
  sharedCommunityKey,
  type SharedCommunityCache,
} from "./community";
export { decideRouting, resolveFallbackHost, resolvePreviewRule, routeByHost } from "./routing";
export type { PreviewRule, RoutingDecision } from "./routing";
export type { CommunityLookup, FetchTheme, ResolverOptions } from "./community";
export { isLocalHost, normalizeHost, originFromHost } from "./schemas/host";
export { toCommunity, themeRowSchema, themeRowsSchema, localeSchema } from "./schemas/community";
export {
  THEME_ROLES,
  FONT_ROLES,
  FONTS,
  themeSchema,
  hexColorSchema,
  fontSchema,
} from "./schemas/theme";
export type { Theme, ThemeRole, FontRole, Font } from "./schemas/theme";
export { themeVariables, FONT_STACKS } from "./theme";
export type { ThemeVariables } from "./theme";
export { contrastRatio, readableForeground, hexVersRgb, luminance } from "./contrast";
export { appIconColors, appIconSvg, APP_ICON_VIEWBOX } from "./icone-app";
export type { AppIconColors } from "./icone-app";
export type { Community, Locale, ThemeRow } from "./schemas/community";
export {
  SENTRY_IDENTITY_TAGS,
  scrubBreadcrumb,
  scrubEvent,
  scrubText,
  scrubUrl,
} from "./observability";
export {
  adresseAConfirmer,
  sessionIdSchema,
  toSessionUser,
  verificationTotpRecente,
} from "./session";
export type { SessionUser } from "./session";
export {
  APP_ROLES,
  MEMBERSHIP_STATUSES,
  SENSITIVE_ROLES,
  appRoleSchema,
  membershipStatusSchema,
  isSensitiveRole,
} from "./schemas/roles";
export type { AppRole, MembershipStatus } from "./schemas/roles";
export {
  emailLinkParamsSchema,
  loginCodeSchema,
  loginEmailSchema,
  loginPasswordSchema,
} from "./schemas/auth";
export {
  DOMAINE_SANS_COURRIEL,
  adresseInterne,
  estAdresseInterne,
  identifiantConnexionSchema,
  motDePasseProvisoire,
  telephoneLisible,
} from "./compte-telephone";
export type { IdentifiantConnexion } from "./compte-telephone";
export {
  INVITABLE_ROLES,
  generateInvitationToken,
  hashInvitationToken,
  invitationFormSchema,
  invitationTokenSchema,
} from "./invitations";
export type { InvitationForm } from "./invitations";
export {
  MOT_DE_PASSE_MINIMUM,
  generateRecoveryCodes,
  hashRecoveryCode,
  newPasswordSchema,
  normalizeRecoveryCode,
} from "./activation";
export { activeChurchChoiceSchema, chooseActiveChurch } from "./active-church";
export {
  CHURCH_WIDE_ROLES,
  canRevokeRole,
  leaderNominationSchema,
  manageableRoles,
  principalTransferSchema,
  proposalDecisionSchema,
  roleGrantSchema,
  roleIdSchema,
} from "./role-management";
export type { ChurchWideRole, RoleAuthority } from "./role-management";
export {
  HOOK_EMAIL_TYPES,
  HOOK_TOLERANCE_SECONDS,
  sendEmailHookSchema,
  verifyHookSignature,
} from "./send-email-hook";
export type { SendEmailHookPayload } from "./send-email-hook";
export {
  DEPT_JOIN_POLICIES,
  GROUP_TYPES,
  churchSettingsSchema,
  departmentDecisionSchema,
  departmentIdSchema,
  groupArchiveSchema,
  departmentRemoveSchema,
  groupCreateSchema,
  groupNameSchema,
  groupRenameSchema,
  DEPARTMENT_ICONS,
  iconeDuDepartement,
  WHATSAPP_GROUP_LINK,
  groupPresentationSchema,
} from "./groups";
export type { ChurchSettingsForm, DepartmentIcon, GroupPresentation, GroupType } from "./groups";
export { MODULE_DEPENDENCIES, MODULE_KEYS, hasModule, moduleToggleSchema } from "./modules";
export type { ModuleKey } from "./modules";
export { PERMISSION_MATRIX, PERMISSION_ROLES } from "./permissions";
export type { PermissionCell, PermissionScope } from "./permissions";
export {
  correspondAuNom,
  membershipIdSchema,
  normaliserNom,
  peopleFilterSchema,
  tribeAssignSchema,
} from "./people";
export type { PeopleFilter } from "./people";
export {
  ficheEditionSchema,
  foyerEnfantSchema,
  foyerResponsableSchema,
  foyerRetraitSchema,
  personneFoyerSchema,
} from "./fiche-edition";
export type { FicheEdition, PersonneFoyer } from "./fiche-edition";
export {
  ENTRY_COOKIE_SECONDS,
  QR_WINDOW_SECONDS,
  isUsableQrSecret,
  qrToken,
  qrWindow,
  signEntryCookie,
  verifyEntryCookie,
  verifyQrToken,
} from "./qr";
export type { QrScope } from "./qr";
export {
  CONSENT_VERSION,
  HEARD_FROM,
  MAX_ENFANTS,
  OTHER_CHURCH,
  ageAu,
  etapeConsentementSchema,
  etapeFoyerSchema,
  etapeIdentiteSchema,
  inscriptionSchema,
} from "./inscription";
export type { Inscription } from "./inscription";
export { welcomeMembershipSchema } from "./welcome";
export {
  PRINTED_CODE_LENGTH,
  generatePrintedCode,
  printedCodeSchema,
  registrationRequestReviewSchema,
} from "./printed-code";
export { memberInvitationSchema, memberInvitationReviewSchema } from "./member-invitations";
export {
  pointageBorneSchema,
  serviceIdSchema,
  serviceSchema,
  serviceTypeSchema,
  serviceArchiveSchema,
  recurrenceRule,
  occurrenceDates,
} from "./services";
export {
  attendanceSchema,
  scanConfirmationSchema,
  ATTENDANCE_PROOF_SECONDS,
  isAttendanceProofFresh,
} from "./attendance";

export {
  adresseEntreeScannee,
  signRegistrationCookie,
  verifyRegistrationCookie,
  REGISTRATION_COOKIE_SECONDS,
} from "./qr";

export { cardCheckinSchema, familyCheckinSchema } from "./attendance";
export { checkinFilterSchema } from "./attendance";
export { attendanceCorrectionSchema, attendanceSummarySchema } from "./attendance";
export type { AttendanceSummary } from "./attendance";
export {
  offlineScopeSchema,
  offlineScopeKey,
  offlinePersonSchema,
  offlineSnapshotSchema,
  offlineEntrySchema,
  offlineFamily,
  sendOfflineEntries,
} from "./offline-attendance";
export type {
  OfflineScope,
  OfflineSnapshot,
  OfflineEntry,
  OfflineSyncResult,
} from "./offline-attendance";
export {
  pastoralMembershipSchema,
  pastoralNoteSchema,
  pastoralNoteRowSchema,
  type PastoralNote,
} from "./pastoral-notes";
export {
  pastoralVisitAddendumSchema,
  pastoralVisitSchema,
  pastoralVisitRowSchema,
  type PastoralVisit,
} from "./pastoral-visits";
export {
  sensitiveNotesFilterSchema,
  sensitiveScopeSchema,
  sensitiveGrantSchema,
  sensitiveGrantIdSchema,
  type SensitiveScope,
} from "./sensitive-access";
export { absenceNoticeSchema, absenceIdSchema } from "./absences";
export {
  FOLLOW_UP_STATES,
  MEMBERSHIP_STEP_KEYS,
  RECORDABLE_STEP_KEYS,
  STATUS_CHANGE_REASONS,
  followUpFilterSchema,
  loi25DeletionSchema,
  membershipRequirementsSchema,
  membershipStepSchema,
  noteLegalHoldSchema,
} from "./follow-up";
export type { FollowUpState, MembershipStepKey, StatusChangeReason } from "./follow-up";
export {
  emailAnnouncementsSchema,
  MESSAGE_AGE_RANGES,
  MESSAGE_FORM_STATUSES,
  messageAudienceFormSchema,
  messageAudienceSchema,
  messageIdSchema,
  messageEditSchema,
  messageWithdrawSchema,
  messageParagraphs,
  messageSendSchema,
  notificationIdSchema,
  unsubscribeTokenSchema,
  type MessageAgeRange,
  type MessageAudience,
} from "./messages";
export {
  livePlatformIdSchema,
  livePlatformSchema,
  livePlatformUrlSchema,
  startLiveSchema,
} from "./live";
export {
  AGENDA_FILTERS,
  agendaQuerySchema,
  ajouterJours,
  ajouterMois,
  dateCivile,
  filtrerProgrammes,
  grilleDuMois,
  joursEntre,
  prochaineFin,
  programmeIcs,
  programmesNonFinis,
  regrouperProgrammes,
  type AgendaFilter,
  type AgendaQuery,
  type GroupeAgenda,
  type Programme,
} from "./agenda";
export {
  abonnementExpire,
  heureCourte,
  avertissementDirectSchema,
  notificationPreferencesSchema,
  pushDeviceIdSchema,
  pushEndpointSchema,
  pushSubscriptionSchema,
  type NotificationPreferences,
  type PushSubscriptionInput,
} from "./push";
export {
  etiquetteSemaine,
  initiales,
  messageSerie,
  pauseSerieSchema,
  reprendreSerieSchema,
  retourMaximal,
  type EtatSemaine,
} from "./serie";
export {
  anniversaireSchema,
  enregistrerSchema,
  prochaineEtape,
  profilSchema,
  retirerEnregistreSchema,
  suppressionCompteSchema,
  type ProchaineEtape,
  type Profil,
} from "./moi";
export {
  MONTANT_MAX_CENTS,
  centsDepuisSaisie,
  donationOptionArchiveSchema,
  donationOptionSchema,
  donIdSchema,
  donCorrectionSchema,
  donNominatifSchema,
  formaterMontant,
  periodeSchema,
  quetesSchema,
  totalCents,
} from "./dons";
export {
  PERIODES,
  pourcentageBarre,
  ecart,
  filtresTableauSchema,
  lireFiltresTableau,
  type FiltresTableau,
  type Periode,
} from "./tableau";
export { abscisse, maximumRond, ordonnee, segments, type Cadre } from "./graphique";
export {
  IMPORT_MAX_LIGNES,
  IMPORT_MAX_OCTETS,
  dateCivileImport,
  fichierImportSchema,
  ligneImportSchema,
  normaliserTitre,
  reconnaitreColonnes,
  simulerImport,
  type ColonneImport,
  type LigneImport,
  type RapportImport,
} from "./import-membres";
export * from "./avis";
export * from "./accueil-fidele";
export * from "./ecrans-fidele";
export * from "./ecrans-admin";
export {
  ADMIN_NOTIFICATION_KINDS,
  adminNotificationReadSchema,
  adminNotificationsSchema,
  adresseNotificationAdmin,
  type AdminNotificationKind,
  type AdminNotifications,
} from "./notifications-admin";
export { egliseVisiteeSchema, type EgliseVisitee } from "./eglise-visitee";
export {
  candidatsFormationSchema,
  membreFormationSchema,
  ROLES_FORMATION,
  type CandidatFormation,
  type RoleFormation,
} from "./formation";
export {
  VERSION_VISITE,
  cleStockageVisite,
  cleVisite,
  espaceVisiteSchema,
  visiteAFaire,
} from "./visite";
export type { EspaceVisite } from "./visite";
export { demarrageSchema, etapesDemarrage } from "./demarrage";
export type { ActionDemarrage, CleEtapeDemarrage, Demarrage, EtapeDemarrage } from "./demarrage";
