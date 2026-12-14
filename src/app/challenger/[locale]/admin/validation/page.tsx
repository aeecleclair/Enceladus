"use client";

import { CompetitionUser } from "@/api";
import { ParticipantData } from "@/components/challenger/admin/validation/ParticipantDataTable";
import { RequiredPurchase } from "@/components/challenger/admin/validation/UserProductsCell";
import { SportQuotaUsage } from "@/components/challenger/admin/validation/GlobalQuotaCard";
import { ValidationTab } from "@/components/challenger/admin/validation/ValidationTab";
import { useCompetitionUsers } from "@/hooks/challenger/useCompetitionUsers";
import { useHasChallengerPermission } from "@/hooks/challenger/useHasChallengerPermission";
import { useParticipant } from "@/hooks/challenger/useParticipant";
import { useProducts } from "@/hooks/challenger/useProducts";
import { useSchoolParticipants } from "@/hooks/challenger/useSchoolParticipants";
import { useSchoolsGeneralQuota } from "@/hooks/challenger/useSchoolsGeneralQuota";
import { useSchoolsProductQuota } from "@/hooks/challenger/useSchoolsProductQuota";
import { useSchoolsPurchases } from "@/hooks/challenger/useSchoolsPurchases";
import { useSportSchools } from "@/hooks/challenger/useSportSchools";
import { useSports } from "@/hooks/challenger/useSports";
import { useSchoolsSportQuota } from "@/hooks/challenger/useSchoolsSportQuota";
import { useSchoolTeams } from "@/hooks/challenger/useSchoolTeams";
import { useMeUser } from "@/hooks/useMeUser";
import { useRouter } from "@/i18n/navigation";
import { formatSchoolName } from "@/lib/challenger/schoolFormatting";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";

import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const Dashboard = () => {
  const router = useRouter();
  const { activeSportSchools: sportSchools } = useSportSchools();
  const { sports } = useSports();
  const { user: currentUser } = useMeUser();
  const { isChallengerAdmin } = useHasChallengerPermission();

  const searchParam = useSearchParams();
  const schoolId = searchParam.get("school_id");
  const { schoolsGeneralQuota, refetchSchoolsGeneralQuota } =
    useSchoolsGeneralQuota({
      schoolId: schoolId || undefined,
    });

  const { schoolsProductQuota, refetchSchoolsProductQuota } =
    useSchoolsProductQuota({
      schoolId: schoolId || undefined,
    });

  const { products } = useProducts();

  const userSchoolId = currentUser?.school_id;
  const canAccessSchool = isChallengerAdmin || schoolId === userSchoolId;

  const effectiveSchoolId = schoolId || userSchoolId;

  const { schoolParticipants, refetchParticipantSchools } =
    useSchoolParticipants({
      schoolId: effectiveSchoolId || "",
    });
  const { schoolsPurchases, refetchSchoolsPurchases } = useSchoolsPurchases({
    schoolId: effectiveSchoolId || "",
  });

  const {
    competitionUsers,
    validateCompetitionUser,
    isValidateLoading,
    invalidateCompetitionUser,
    isInvalidateLoading,
    deleteCompetitionUser,
    isDeleteLoading,
    cancelCompetitionUser,
  } = useCompetitionUsers();

  const { deleteParticipant } = useParticipant();

  /**
   * The per-sport quotas of *this* school, not of one sport across every
   * school: the backend checks `SchoolSportQuota` per (school, sport) pair.
   */
  const { schoolsSportQuota, refetchSchoolsSportQuota } = useSchoolsSportQuota({
    schoolId: effectiveSchoolId || undefined,
  });

  const { schoolTeams, refetchTeams } = useSchoolTeams({
    schoolId: effectiveSchoolId || undefined,
  });

  const onValidate = (userId: string) => {
    validateCompetitionUser(userId, () => {});
  };

  const onInvalidate = (userId: string) => {
    invalidateCompetitionUser(userId, () => {});
  };

  const onDelete = (userId: string, sportId: string, isAthlete: boolean) => {
    if (isAthlete)
      deleteParticipant(sportId, userId, () => {
        deleteCompetitionUser(userId, () => {});
      });
    else deleteCompetitionUser(userId, () => {});
  };

  const onCancel = (userId: string) => {
    cancelCompetitionUser(userId, () => {});
  };

  const participantTableData: ParticipantData[] = useMemo(() => {
    return (
      competitionUsers
        ?.filter((user) => user.user.school_id === effectiveSchoolId)
        .map((user) => {
          const getSportName = (sportId: string) => {
            return sports?.find((s) => s.id === sportId)?.name || sportId;
          };

          const getParticipantType = (user: CompetitionUser) => {
            const types = [];
            if (user.is_athlete) types.push("Athlète");
            if (user.is_pompom) types.push("Pompom");
            if (user.is_fanfare) types.push("Fanfare");
            if (user.is_cameraman) types.push("Cameraman");
            // Handle volunteer - either explicit or no other roles
            if (
              !user.is_athlete &&
              !user.is_pompom &&
              !user.is_fanfare &&
              !user.is_cameraman
            ) {
              types.push("Bénévole");
            }
            return types.join(", ");
          };

          const userPurchases = schoolsPurchases
            ? schoolsPurchases[user.user_id]
              ? schoolsPurchases[user.user_id]
              : []
            : [];
          const hasPaid = userPurchases
            .filter((purchase) => {
              const product = products?.find(
                (p) => p.id === purchase.product_variant.product_id,
              );
              return product && product.required;
            })
            .some((purchase) => purchase.validated);

          const partialPaid = userPurchases.some(
            (purchase) => !purchase.validated,
          );

          console.log("userPurchases", userPurchases);

          const requiredPurchases: RequiredPurchase = [];

          userPurchases.forEach((purchase) => {
            const product = products?.find((p) =>
              (p?.variants ?? []).find(
                (v) => v.id === purchase.product_variant_id,
              ),
            );

            const variant = (product?.variants ?? []).find(
              (v) => v.id === purchase.product_variant_id,
            );

            if (variant && product && product.required)
              requiredPurchases.push({
                product_variant_id: purchase.product_variant_id,
                quantity: purchase.quantity,
                validated: purchase.validated,
                variant: variant,
                product: product,
              });
          });

          console.log("requiredPurchases", requiredPurchases);

          const requiredProductNames = requiredPurchases
            .map((p) => p.product?.name)
            .filter(Boolean) as string[];

          if (user.is_athlete) {
            const participant = schoolParticipants?.find(
              (p) => p.user_id === user.user_id,
            );
            return {
              userId: user.user_id,
              sportId: participant?.sport_id || "",
              sportName: getSportName(participant?.sport_id || ""),
              fullName: `${user.user?.firstname || ""} ${user.user?.name || ""}`,
              email: user.user?.email || "",
              isLicenseValid: participant?.is_license_valid || false,
              teamId: participant?.team_id || "",
              teamName: participant?.team.name || "",
              isCaptain: participant?.team.captain_id === user.user_id || false,
              isSubstitute: participant?.substitute || false,
              isValidated: user.validated || false,
              participantType: getParticipantType(user),
              hasPaid: hasPaid,
              partialPaid: partialPaid,
              allowPictures: user.allow_pictures || false,
              requiredPurchases: requiredPurchases,
              requiredProductNames: requiredProductNames,
            };
          }
          return {
            userId: user.user_id,
            sportId: undefined,
            sportName: undefined,
            fullName: `${user.user?.firstname || ""} ${user.user?.name || ""}`,
            email: user.user?.email || "",
            isLicenseValid: undefined,
            teamId: undefined,
            teamName: undefined,
            isCaptain: false,
            isSubstitute: false,
            isValidated: user.validated || false,
            participantType: getParticipantType(user),
            hasPaid: hasPaid,
            partialPaid: partialPaid,
            allowPictures: user.allow_pictures || false,
            requiredPurchases: requiredPurchases,
            requiredProductNames: requiredProductNames,
          };
        }) || []
    );
  }, [
    competitionUsers,
    sports,
    schoolParticipants,
    effectiveSchoolId,
    schoolsPurchases,
    products,
  ]);

  const validatedCounts: Record<string, number> = useMemo(() => {
    const counts: Record<string, number> = {
      athlete_quota: 0,
      cameraman_quota: 0,
      pompom_quota: 0,
      fanfare_quota: 0,
      athlete_cameraman_quota: 0,
      athlete_pompom_quota: 0,
      athlete_fanfare_quota: 0,
      non_athlete_cameraman_quota: 0,
      non_athlete_pompom_quota: 0,
      non_athlete_fanfare_quota: 0,
    };
    participantTableData.forEach((p) => {
      if (p.isValidated) {
        if (p.participantType.includes("Athlète")) counts.athlete_quota++;
        if (p.participantType.includes("Cameraman")) counts.cameraman_quota++;
        if (p.participantType.includes("Pompom")) counts.pompom_quota++;
        if (p.participantType.includes("Fanfare")) counts.fanfare_quota++;

        if (
          p.participantType.includes("Athlète") &&
          p.participantType.includes("Cameraman")
        )
          counts.athlete_cameraman_quota++;
        if (
          p.participantType.includes("Athlète") &&
          p.participantType.includes("Pompom")
        )
          counts.athlete_pompom_quota++;
        if (
          p.participantType.includes("Athlète") &&
          p.participantType.includes("Fanfare")
        )
          counts.athlete_fanfare_quota++;
        if (
          !p.participantType.includes("Athlète") &&
          p.participantType.includes("Cameraman")
        )
          counts.non_athlete_cameraman_quota++;
        if (
          !p.participantType.includes("Athlète") &&
          p.participantType.includes("Pompom")
        )
          counts.non_athlete_pompom_quota++;
        if (
          !p.participantType.includes("Athlète") &&
          p.participantType.includes("Fanfare")
        )
          counts.non_athlete_fanfare_quota++;
      }
    });
    return counts;
  }, [participantTableData]);

  const schoolsProductQuotaUsed: Record<string, number> = useMemo(() => {
    const used: Record<string, number> = {};
    competitionUsers
      ?.filter(
        (user) => user.user.school_id === effectiveSchoolId && user.validated,
      )
      .forEach((user) => {
        const userPurchases = schoolsPurchases?.[user.user_id] ?? [];
        userPurchases.forEach((purchase) => {
          const product = products?.find((p) =>
            (p?.variants ?? []).some(
              (v) => v.id === purchase.product_variant_id,
            ),
          );

          if (product) used[product.id] = (used[product.id] || 0) + 1;
        });
      });
    return used;
  }, [competitionUsers, effectiveSchoolId, products, schoolsPurchases]);

  const sportQuotaUsage: SportQuotaUsage[] = useMemo(
    () =>
      (schoolsSportQuota ?? []).map((quota) => ({
        sportId: quota.sport_id,
        sportName:
          sports?.find((sport) => sport.id === quota.sport_id)?.name ??
          quota.sport_id,
        participants: (schoolParticipants ?? []).filter(
          (participant) =>
            participant.sport_id === quota.sport_id &&
            participant.user.validated,
        ).length,
        participantQuota: quota.participant_quota ?? null,
        teams: (schoolTeams ?? []).filter(
          (team) => team.sport_id === quota.sport_id,
        ).length,
        teamQuota: quota.team_quota ?? null,
      })),
    [schoolsSportQuota, sports, schoolParticipants, schoolTeams],
  );

  useEffect(() => {
    if (effectiveSchoolId) {
      refetchParticipantSchools();
      refetchSchoolsGeneralQuota();
      refetchSchoolsProductQuota();
      refetchSchoolsPurchases();
      refetchSchoolsSportQuota();
      refetchTeams();
    }
  }, [
    effectiveSchoolId,
    refetchParticipantSchools,
    refetchSchoolsGeneralQuota,
    refetchSchoolsProductQuota,
    refetchSchoolsPurchases,
    refetchSchoolsSportQuota,
    refetchTeams,
  ]);

  const schoolCompetitionUsersCounter: string[][] = useMemo(() => {
    if (!competitionUsers || !sportSchools) return [];
    return sportSchools.map((school) => {
      const participants = competitionUsers.filter(
        (user) => user.user.school_id === school.school_id,
      );
      return [school.school_id, participants.length.toString()];
    });
  }, [competitionUsers, sportSchools]);

  if (!schoolId && userSchoolId) {
    router.push(`/admin/validation?school_id=${userSchoolId}`);
    return null;
  }

  if (schoolId && !canAccessSchool) {
    router.push(`/admin/validation?school_id=${userSchoolId}`);
    return null;
  }

  if (!effectiveSchoolId) {
    return (
      <div className="flex items-center justify-center h-full mt-10">
        <p className="text-gray-500">Aucune école associée à votre compte</p>
      </div>
    );
  }

  const school = sportSchools?.find((s) => s.school_id === effectiveSchoolId);

  const totalParticipants = participantTableData.length;
  const totalValidated = participantTableData.filter(
    (p) => p.isValidated,
  ).length;

  const totalTeams = new Set(
    participantTableData.map((p) => p.teamId).filter(Boolean),
  ).size;

  return (
    <div className="space-y-6">
      {/* Header with title and action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Validation</h1>
          <p className="text-muted-foreground">
            Gestion des participants de{" "}
            {school ? formatSchoolName(school.school.name) : "l'école"}
          </p>
        </div>
      </div>

      {isChallengerAdmin ? (
        sportSchools &&
        sportSchools.length > 0 && (
          <Tabs
            value={effectiveSchoolId}
            onValueChange={(value) => {
              router.push(`/admin/validation?school_id=${value}`);
            }}
            className="w-full"
          >
            <TabsList className="flex w-full overflow-x-auto justify-start mb-6 h-auto gap-2">
              {sportSchools.map((school) => {
                const participants = schoolParticipants?.filter(
                  (p) => p.school_id === school.school_id,
                );

                return (
                  <TabsTrigger
                    key={school.school_id}
                    value={school.school_id}
                    className="relative"
                  >
                    <div className="flex items-center gap-2">
                      {formatSchoolName(school.school.name)}
                      <Badge variant={"secondary"} className="text-xs">
                        {schoolCompetitionUsersCounter.find(
                          (s) => s[0] === school.school_id,
                        )
                          ? schoolCompetitionUsersCounter.find(
                              (s) => s[0] === school.school_id,
                            )![1]
                          : participants
                            ? participants.length
                            : 0}
                      </Badge>
                    </div>
                  </TabsTrigger>
                );
              })}
            </TabsList>
            <TabsContent key={effectiveSchoolId} value={effectiveSchoolId!}>
              <ValidationTab
                participantTableData={participantTableData}
                onValidate={onValidate}
                onInvalidate={onInvalidate}
                onDelete={onDelete}
                onCancel={onCancel}
                isValidateLoading={isValidateLoading}
                isInvalidateLoading={isInvalidateLoading}
                isDeleteLoading={isDeleteLoading}
                school={school}
                totalParticipants={totalParticipants}
                totalValidated={totalValidated}
                totalTeams={totalTeams}
                sportQuotaUsage={sportQuotaUsage}
                schoolsProductQuota={schoolsProductQuota}
                schoolsGeneralQuota={schoolsGeneralQuota}
                schoolsProductQuotaUsed={schoolsProductQuotaUsed}
                products={products}
                validatedCounts={validatedCounts}
              />
            </TabsContent>
          </Tabs>
        )
      ) : (
        <ValidationTab
          participantTableData={participantTableData}
          onValidate={onValidate}
          onInvalidate={onInvalidate}
          onDelete={onDelete}
          onCancel={onCancel}
          isValidateLoading={isValidateLoading}
          isInvalidateLoading={isInvalidateLoading}
          isDeleteLoading={isDeleteLoading}
          school={school}
          totalParticipants={totalParticipants}
          totalValidated={totalValidated}
          totalTeams={totalTeams}
          sportQuotaUsage={sportQuotaUsage}
          schoolsProductQuota={schoolsProductQuota}
          schoolsGeneralQuota={schoolsGeneralQuota}
          schoolsProductQuotaUsed={schoolsProductQuotaUsed}
          products={products}
          validatedCounts={validatedCounts}
        />
      )}
    </div>
  );
};

export default Dashboard;
