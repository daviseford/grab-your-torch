import { describe, expect, it } from "vitest";
import type { CastawayId } from "../../types";
import { getEnhancedSurvivorPoints } from "../../utils/scoringUtils";
import { BASE_PLAYER_SCORING } from "../scoring";
import {
  SEASON_51_CASTAWAY_LOOKUP,
  SEASON_51_CHALLENGES,
  SEASON_51_ELIMINATIONS,
  SEASON_51_EPISODES,
  SEASON_51_EVENTS,
  SEASON_51_PLAYERS,
  SEASON_51_VOTE_HISTORY,
} from "../season_51";

const inEpisode = <T extends { episode_num: number }>(
  records: Record<string, T>,
  episodeNum: number,
): T[] => Object.values(records).filter((r) => r.episode_num === episodeNum);

/**
 * Season 51 episode 1 as published in doehm/survivoR@7336413. These pin the
 * bundled results to the source rows so a regeneration that drops or reshapes
 * them is caught before it reaches Firestore. Each block covers only its own
 * episode, so importing a later one leaves it standing.
 */
describe("season 51 episode 1", () => {
  it("has an aired first episode that is not a finale", () => {
    expect(SEASON_51_EPISODES[0]).toMatchObject({
      id: "episode_1",
      name: "Permanent Uncertainty",
      air_date: "2026-09-23",
      finale: false,
    });
  });

  it("credits the Savu tribe immunity win and the first boot", () => {
    expect(inEpisode(SEASON_51_CHALLENGES, 1)).toHaveLength(1);
    expect(SEASON_51_CHALLENGES.challenge_0.episode_num).toBe(1);
    expect(SEASON_51_CHALLENGES.challenge_0.variant).toBe("team_immunity");
    expect(SEASON_51_CHALLENGES.challenge_0.winning_castaways).toHaveLength(10);

    expect(inEpisode(SEASON_51_ELIMINATIONS, 1)).toEqual([
      expect.objectContaining({ castaway_id: "US0752", variant: "tribal" }),
    ]);
  });

  it("records the idol find and both shot in the dark plays", () => {
    expect(
      inEpisode(SEASON_51_EVENTS, 1).map((e) => [e.castaway_id, e.action]),
    ).toEqual([
      ["US0771", "find_idol"],
      ["US0752", "use_shot_in_the_dark_unsuccessfully"],
      ["US0763", "use_shot_in_the_dark_unsuccessfully"],
    ]);
    // Shot in the dark players cast no vote, so 10 source rows become 8 votes.
    expect(inEpisode(SEASON_51_VOTE_HISTORY, 1)).toHaveLength(8);
  });

  it("uses only known castaways and scored actions", () => {
    const castawayIds = [
      ...Object.values(SEASON_51_CHALLENGES).flatMap(
        (c) => c.winning_castaways,
      ),
      ...Object.values(SEASON_51_ELIMINATIONS).map((e) => e.castaway_id),
      ...Object.values(SEASON_51_EVENTS).map((e) => e.castaway_id),
      ...Object.values(SEASON_51_VOTE_HISTORY).flatMap((v) => [
        v.voter_castaway_id,
        v.target_castaway_id,
        v.voted_out_castaway_id,
      ]),
    ];
    for (const id of castawayIds) {
      expect(SEASON_51_CASTAWAY_LOOKUP).toHaveProperty(id);
    }

    const scoredActions = new Set(BASE_PLAYER_SCORING.map((r) => r.action));
    for (const event of Object.values(SEASON_51_EVENTS)) {
      expect(scoredActions).toContain(event.action);
    }
    for (const challenge of Object.values(SEASON_51_CHALLENGES)) {
      expect(scoredActions).toContain(challenge.variant);
    }
  });
});

/**
 * Season 51 episode 2 as published in doehm/survivoR@6b2bcdc: Toka (the ten
 * castaways below) won the reward challenge "Five Blind Mice" (challenge_id 2)
 * and the immunity challenge "Hartford Whalers" (3); Ana Sani was voted out
 * 6 to 4 over Eric Macksoud; Jelly found a hidden immunity idol on day 4.
 * survivoR has no journey for the episode.
 */
describe("season 51 episode 2", () => {
  const TOKA = [
    "US0754",
    "US0756",
    "US0757",
    "US0760",
    "US0761",
    "US0763",
    "US0765",
    "US0767",
    "US0768",
    "US0770",
  ];

  it("is the second aired episode, not a finale and not the merge", () => {
    expect(SEASON_51_EPISODES.length).toBeGreaterThanOrEqual(2);
    expect(SEASON_51_EPISODES[1]).toMatchObject({
      id: "episode_2",
      order: 2,
      name: "Weaponized Honesty",
      air_date: "2026-09-30",
      finale: false,
      merge_occurs: false,
    });
  });

  it("credits Toka's reward and immunity wins and the second boot", () => {
    const challenges = inEpisode(SEASON_51_CHALLENGES, 2);
    expect(challenges.map((c) => c.variant)).toEqual([
      "team_reward",
      "team_immunity",
    ]);
    for (const c of challenges) {
      expect([...c.winning_castaways].sort()).toEqual(TOKA);
    }
    expect(inEpisode(SEASON_51_ELIMINATIONS, 2)).toEqual([
      expect.objectContaining({
        castaway_id: "US0755",
        order: 2,
        variant: "tribal",
      }),
    ]);
  });

  it("records Jelly's idol find and the 6 to 4 vote", () => {
    expect(
      inEpisode(SEASON_51_EVENTS, 2).map((e) => [e.castaway_id, e.action]),
    ).toEqual([["US0756", "find_idol"]]);

    const votes = inEpisode(SEASON_51_VOTE_HISTORY, 2);
    expect(votes).toHaveLength(10);
    const tally = new Map<string, number>();
    for (const v of votes) {
      expect(v.voted_out_castaway_id).toBe("US0755");
      tally.set(
        v.target_castaway_id,
        (tally.get(v.target_castaway_id) ?? 0) + 1,
      );
    }
    expect(Object.fromEntries(tally)).toEqual({ US0755: 6, US0762: 4 });
  });

  it("scores the episode under the existing rules", () => {
    const totals = Object.fromEntries(
      SEASON_51_PLAYERS.map((p) => [
        p.castaway_id,
        getEnhancedSurvivorPoints(
          Object.values(SEASON_51_CHALLENGES),
          Object.values(SEASON_51_ELIMINATIONS),
          Object.values(SEASON_51_EVENTS),
          2,
          p.castaway_id as CastawayId,
        ).total,
      ]),
    );
    const points = (action: string) =>
      BASE_PLAYER_SCORING.find((r) => r.action === action)!.fixed_value!;

    for (const id of TOKA) {
      expect(totals[id]).toBe(
        points("team_reward") +
          points("team_immunity") +
          (id === "US0756" ? points("find_idol") : 0),
      );
    }
    // An eliminated castaway earns the episode number.
    expect(totals.US0755).toBe(2);
    expect(totals.US0752).toBe(0);
    const savuStillIn = SEASON_51_PLAYERS.map((p) => p.castaway_id).filter(
      (id) => !TOKA.includes(id) && id !== "US0755" && id !== "US0752",
    );
    expect(savuStillIn).toHaveLength(9);
    for (const id of savuStillIn) expect(totals[id]).toBe(0);
  });
});

/**
 * Season 51 episode 3 as published in doehm/survivoR@2b8c3a3, which has no
 * challenge_description row for its challenge (4). Savu (the seven castaways below) won the combined
 * immunity and reward challenge; Rob Antonson quit on day 6; Patt Cannaday was
 * voted out 6 to 5 over Danny Kilby; Carter Krull received Rob's idol; Devin
 * Way and Brady Booker found extra votes, and Brady gave his to Maggie Nestor.
 * survivoR has no journey for the episode.
 */
describe("season 51 episode 3", () => {
  const SAVU = [
    "US0753",
    "US0759",
    "US0762",
    "US0764",
    "US0766",
    "US0769",
    "US0772",
  ];

  it("is the third aired episode, not a finale and not the merge", () => {
    expect(SEASON_51_EPISODES[2]).toMatchObject({
      id: "episode_3",
      order: 3,
      name: "What I'm Smellin' Is Stinky",
      air_date: "2026-10-07",
      finale: false,
      merge_occurs: false,
    });
  });

  it("credits Savu's immunity and reward win, the quit and the boot", () => {
    const challenges = inEpisode(SEASON_51_CHALLENGES, 3);
    expect(challenges.map((c) => c.variant)).toEqual([
      "team_immunity",
      "team_reward",
    ]);
    for (const c of challenges) {
      expect([...c.winning_castaways].sort()).toEqual(SAVU);
    }
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 3).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([
      ["US0771", 3, "quitter"],
      ["US0770", 4, "tribal"],
    ]);
  });

  it("records the advantage events and the 6 to 5 vote", () => {
    expect(
      inEpisode(SEASON_51_EVENTS, 3).map((e) => [e.castaway_id, e.action]),
    ).toEqual([
      ["US0758", "win_idol"],
      ["US0761", "find_extra_vote"],
      ["US0757", "find_extra_vote"],
      ["US0767", "win_other_advantage"],
    ]);

    const votes = inEpisode(SEASON_51_VOTE_HISTORY, 3);
    expect(votes).toHaveLength(11);
    const tally = new Map<string, number>();
    for (const v of votes) {
      expect(v.voted_out_castaway_id).toBe("US0770");
      expect(v.nullified).toBe(false);
      tally.set(
        v.target_castaway_id,
        (tally.get(v.target_castaway_id) ?? 0) + 1,
      );
    }
    expect(Object.fromEntries(tally)).toEqual({ US0770: 6, US0760: 5 });
  });

  it("scores the episode under the existing rules", () => {
    const totals = Object.fromEntries(
      SEASON_51_PLAYERS.map((p) => [
        p.castaway_id,
        getEnhancedSurvivorPoints(
          Object.values(SEASON_51_CHALLENGES),
          Object.values(SEASON_51_ELIMINATIONS),
          Object.values(SEASON_51_EVENTS),
          3,
          p.castaway_id as CastawayId,
        ).total,
      ]),
    );
    const points = (action: string) =>
      BASE_PLAYER_SCORING.find((r) => r.action === action)!.fixed_value!;

    for (const id of SAVU) {
      expect(totals[id]).toBe(points("team_immunity") + points("team_reward"));
    }
    expect(totals.US0758).toBe(points("win_idol"));
    expect(totals.US0761).toBe(points("find_extra_vote"));
    expect(totals.US0757).toBe(points("find_extra_vote"));
    expect(totals.US0767).toBe(points("win_other_advantage"));
    // The quit comes first; the boot is the episode's second elimination.
    expect(totals.US0771).toBe(3 + points("quitter"));
    expect(totals.US0770).toBe(3.5);

    const scored = new Set([
      ...SAVU,
      "US0758",
      "US0761",
      "US0757",
      "US0767",
      "US0771",
      "US0770",
    ]);
    const others = SEASON_51_PLAYERS.map((p) => p.castaway_id).filter(
      (id) => !scored.has(id),
    );
    expect(others).toHaveLength(8);
    for (const id of others) expect(totals[id]).toBe(0);
  });
});

/**
 * Season 51 episode 4 as published in doehm/survivoR@c0f2511, which describes
 * no challenge after Episode 2. After the second swap, Toka and Dina won the
 * combined immunity and reward challenge (5); Jenna Doore was voted out of
 * Savu 4 to 1. The four advantage rows are holdings, not finds, and survivoR
 * has no journey for the episode.
 */
describe("season 51 episode 4", () => {
  const TOKA = ["US0754", "US0757", "US0758", "US0764", "US0767", "US0768"];
  const DINA = ["US0759", "US0760", "US0762", "US0765", "US0766", "US0772"];

  it("is the fourth aired episode, not a finale and not the merge", () => {
    expect(SEASON_51_EPISODES[3]).toMatchObject({
      id: "episode_4",
      order: 4,
      name: "That's the Magic of Survivor",
      air_date: "2026-10-14",
      finale: false,
      merge_occurs: false,
    });
  });

  it("credits Toka and Dina's immunity and reward wins and the boot", () => {
    const challenges = inEpisode(SEASON_51_CHALLENGES, 4);
    expect(
      challenges.map((c) => [c.variant, [...c.winning_castaways].sort()]),
    ).toEqual([
      ["team_immunity", TOKA],
      ["team_immunity", DINA],
      ["team_reward", TOKA],
      ["team_reward", DINA],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 4).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([["US0763", 5, "tribal"]]);
    expect(inEpisode(SEASON_51_EVENTS, 4)).toEqual([]);

    const votes = inEpisode(SEASON_51_VOTE_HISTORY, 4);
    expect(votes).toHaveLength(5);
    for (const v of votes) expect(v.voted_out_castaway_id).toBe("US0763");
    expect(votes.filter((v) => v.target_castaway_id === "US0763")).toHaveLength(
      4,
    );
  });

  it("scores the episode under the existing rules", () => {
    const points = (action: string) =>
      BASE_PLAYER_SCORING.find((r) => r.action === action)!.fixed_value!;
    for (const p of SEASON_51_PLAYERS) {
      const total = getEnhancedSurvivorPoints(
        Object.values(SEASON_51_CHALLENGES),
        Object.values(SEASON_51_ELIMINATIONS),
        Object.values(SEASON_51_EVENTS),
        4,
        p.castaway_id as CastawayId,
      ).total;
      const expected = [...TOKA, ...DINA].includes(p.castaway_id)
        ? points("team_immunity") + points("team_reward")
        : p.castaway_id === "US0763"
          ? 4
          : 0;
      expect([p.castaway_id, total]).toEqual([p.castaway_id, expected]);
    }
  });
});

/**
 * Season 51 episode 5 as published in doehm/survivoR@00ecda0. Toka won the
 * combined immunity and reward challenge, so Savu and Dina both went to
 * Tribal: Alexis Levine was voted out of Savu, and Linnea Capobianco was
 * voted out of Dina after two tied votes and a deadlock the remaining voters
 * settled by agreement. On her journey Maggie won an extra vote and had to
 * give away a second one; Lewis and Kilby each received one and played it.
 *
 * doehm/survivoR@d2bdda6 recorded the deadlock as a "Unanimous decision"
 * with no votes cast, replacing four "Deadlock consensus" votes for Linnea,
 * and renumbered Maggie's handover. Points are unchanged.
 */
describe("season 51 episode 5", () => {
  const TOKA = ["US0754", "US0757", "US0758", "US0764", "US0767", "US0768"];

  it("is the fifth aired episode, not a finale and not the merge", () => {
    expect(SEASON_51_EPISODES[4]).toMatchObject({
      id: "episode_5",
      order: 5,
      name: "Not Here to Get a Pedicure",
      air_date: "2026-10-21",
      finale: false,
      merge_occurs: false,
    });
  });

  it("credits Toka's wins, both boots and the extra votes", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 5).map((c) => [
        c.variant,
        [...c.winning_castaways].sort(),
      ]),
    ).toEqual([
      ["team_immunity", TOKA],
      ["team_reward", TOKA],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 5).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([
      ["US0753", 6, "tribal"],
      ["US0766", 7, "tribal"],
    ]);
    expect(
      inEpisode(SEASON_51_EVENTS, 5)
        .map((e) => `${e.castaway_id}:${e.action}`)
        .sort(),
    ).toEqual([
      "US0760:use_extra_vote",
      "US0760:win_other_advantage",
      "US0765:use_extra_vote",
      "US0765:win_other_advantage",
      "US0767:find_extra_vote",
      "US0767:go_on_journey",
      "US0767:journey_risked_vote",
      "US0767:journey_won_game",
      "US0767:win_extra_vote",
    ]);

    // The deadlock was settled by a unanimous decision: no third vote.
    const votes = inEpisode(SEASON_51_VOTE_HISTORY, 5);
    expect(votes).toHaveLength(16);
    expect(votes.filter((v) => v.vote_order === 3)).toEqual([]);
  });

  it("scores the episode under the existing rules", () => {
    const points = (action: string) =>
      BASE_PLAYER_SCORING.find((r) => r.action === action)!.fixed_value!;
    const toka = points("team_immunity") + points("team_reward");
    const expected: Record<string, number> = {
      ...Object.fromEntries(TOKA.map((id) => [id, toka])),
      US0767:
        toka +
        points("find_extra_vote") +
        points("go_on_journey") +
        points("journey_risked_vote") +
        points("journey_won_game") +
        points("win_extra_vote"),
      US0765: points("win_other_advantage") + points("use_extra_vote"),
      US0760: points("win_other_advantage") + points("use_extra_vote"),
      US0753: 5,
      US0766: 5.5,
    };
    for (const p of SEASON_51_PLAYERS) {
      const total = getEnhancedSurvivorPoints(
        Object.values(SEASON_51_CHALLENGES),
        Object.values(SEASON_51_ELIMINATIONS),
        Object.values(SEASON_51_EVENTS),
        5,
        p.castaway_id as CastawayId,
      ).total;
      expect([p.castaway_id, total]).toEqual([
        p.castaway_id,
        expected[p.castaway_id] ?? 0,
      ]);
    }
  });
});

/**
 * Season 51 episode 6 as published in doehm/survivoR@d2bdda6. Toka and Dina
 * won immunity, so Savu went to Tribal and Ori Cohen was voted out after a
 * failed shot in the dark. At the summit Kristin stayed on Exile Island and
 * earned a tethered idol (also recorded as a find), while Ori and Sharonda
 * went back to camp with a ribs-and-corn meal that scores only the journey.
 *
 * doehm/survivoR@7c96d3e removed Jelly's (US0756) vote for Ori, leaving
 * Devin's as the only recorded vote. Votes score nothing; points are unchanged.
 */
describe("season 51 episode 6", () => {
  const TOKA = ["US0754", "US0757", "US0758", "US0764", "US0767", "US0768"];
  const DINA = ["US0759", "US0760", "US0762", "US0765", "US0772"];

  it("is the sixth aired episode, not a finale and not the merge", () => {
    expect(SEASON_51_EPISODES[5]).toMatchObject({
      id: "episode_6",
      order: 6,
      name: "I Love Crying",
      air_date: "2026-10-28",
      finale: false,
      merge_occurs: false,
      post_merge: false,
    });
  });

  it("credits both immunity wins, the boot, the summit and the votes", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 6).map((c) => [
        c.variant,
        [...c.winning_castaways].sort(),
      ]),
    ).toEqual([
      ["team_immunity", TOKA],
      ["team_immunity", DINA],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 6).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([["US0769", 8, "tribal"]]);
    expect(
      inEpisode(SEASON_51_EVENTS, 6)
        .map((e) => `${e.castaway_id}:${e.action}`)
        .sort(),
    ).toEqual([
      "US0764:find_idol",
      "US0764:go_on_journey",
      "US0764:journey_risked_vote",
      "US0764:journey_won_game",
      "US0764:win_idol",
      "US0769:go_on_journey",
      "US0769:use_shot_in_the_dark_unsuccessfully",
      "US0772:go_on_journey",
    ]);
    // Ori's shot in the dark replaces his vote; Devin and Jelly voted for him
    // (survivoR 04d4a558 added Jelly's vote, which earlier releases lacked).
    const votes = inEpisode(SEASON_51_VOTE_HISTORY, 6);
    expect(votes.map((v) => v.voter_castaway_id).sort()).toEqual([
      "US0756",
      "US0761",
    ]);
    for (const v of votes) expect(v.target_castaway_id).toBe("US0769");
  });

  it("scores the episode under the existing rules", () => {
    const points = (action: string) =>
      BASE_PLAYER_SCORING.find((r) => r.action === action)!.fixed_value!;
    const immune = points("team_immunity");
    const expected: Record<string, number> = {
      ...Object.fromEntries([...TOKA, ...DINA].map((id) => [id, immune])),
      US0764:
        immune +
        points("find_idol") +
        points("go_on_journey") +
        points("journey_risked_vote") +
        points("journey_won_game") +
        points("win_idol"),
      US0772: immune + points("go_on_journey"),
      US0769:
        6 +
        points("go_on_journey") +
        points("use_shot_in_the_dark_unsuccessfully"),
    };
    for (const p of SEASON_51_PLAYERS) {
      const total = getEnhancedSurvivorPoints(
        Object.values(SEASON_51_CHALLENGES),
        Object.values(SEASON_51_ELIMINATIONS),
        Object.values(SEASON_51_EVENTS),
        6,
        p.castaway_id as CastawayId,
      ).total;
      expect([p.castaway_id, total]).toEqual([
        p.castaway_id,
        expected[p.castaway_id] ?? 0,
      ]);
    }
  });
});

/**
 * Season 51 episode 7 as published in doehm/survivoR@7c96d3e: the merge. All
 * 13 remaining castaways merged, ten won the individual reward, Mike won
 * individual immunity and Brady was voted out 9 to 4 over Eric. Kristin gave
 * her tethered idol to Sharonda; the recipient's "Received" row scores it.
 * doehm/survivoR@b161c05 then named the merged tribe Tovuto (it was "Merged",
 * and Episode 7's challenge, tribe and vote rows carried the original tribes);
 * only the vote rows' tribe label reaches this file, and no score moves.
 */
describe("season 51 episode 7", () => {
  const MERGED = [
    "US0754",
    "US0756",
    "US0757",
    "US0758",
    "US0759",
    "US0760",
    "US0761",
    "US0762",
    "US0764",
    "US0765",
    "US0767",
    "US0768",
    "US0772",
  ];
  const REWARD = [
    "US0754",
    "US0756",
    "US0757",
    "US0758",
    "US0760",
    "US0761",
    "US0762",
    "US0765",
    "US0767",
    "US0768",
  ];

  it("is the seventh episode, the merge and not a finale", () => {
    expect(SEASON_51_EPISODES[6]).toMatchObject({
      id: "episode_7",
      order: 7,
      name: "The Girl at the Prom",
      air_date: "2026-11-04",
      finale: false,
      merge_occurs: true,
      post_merge: true,
    });
  });

  it("credits the reward, immunity, merge, idol, boot and votes", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 7).map((c) => [
        c.variant,
        [...c.winning_castaways].sort(),
      ]),
    ).toEqual([
      ["reward", REWARD],
      ["immunity", ["US0768"]],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 7).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([["US0757", 9, "tribal"]]);
    expect(
      inEpisode(SEASON_51_EVENTS, 7)
        .map((e) => `${e.castaway_id}:${e.action}`)
        .sort(),
    ).toEqual(
      [...MERGED.map((id) => `${id}:make_merge`), "US0772:win_idol"].sort(),
    );
    const votes = inEpisode(SEASON_51_VOTE_HISTORY, 7);
    expect(votes.map((v) => v.voter_castaway_id).sort()).toEqual(MERGED);
    const against = (id: string) =>
      votes.filter((v) => v.target_castaway_id === id).length;
    expect([against("US0757"), against("US0762")]).toEqual([9, 4]);
  });

  it("records the Episode 7 votes under the merged tribe Tovuto", () => {
    const tribes = (episodes: number[]) => [
      ...new Set(
        Object.values(SEASON_51_VOTE_HISTORY)
          .filter((v) => episodes.includes(v.episode_num))
          .map((v) => v.tribe),
      ),
    ];
    expect(inEpisode(SEASON_51_VOTE_HISTORY, 7)).toHaveLength(13);
    expect(tribes([7])).toEqual(["Tovuto"]);
    // The rename is the merge only: pre-merge votes keep their own tribes.
    expect(tribes([1, 2, 3, 4, 5, 6]).sort()).toEqual(["Dina", "Savu", "Toka"]);
  });

  it("scores the episode under the existing rules", () => {
    const points = (action: string) =>
      BASE_PLAYER_SCORING.find((r) => r.action === action)!.fixed_value!;
    const expected: Record<string, number> = Object.fromEntries(
      MERGED.map((id) => [
        id,
        points("make_merge") + (REWARD.includes(id) ? points("reward") : 0),
      ]),
    );
    expected.US0768 += points("immunity");
    expected.US0772 += points("win_idol");
    // Voted out in episode 7. survivoR 04d4a558 adds that he later quit the
    // jury ("8th voted out; Quit"); a reviewed correction keeps him a regular
    // boot (#324), so this stays 11.
    expected.US0757 += 7;
    expect(expected.US0757).toBe(11);
    for (const p of SEASON_51_PLAYERS) {
      const total = getEnhancedSurvivorPoints(
        Object.values(SEASON_51_CHALLENGES),
        Object.values(SEASON_51_ELIMINATIONS),
        Object.values(SEASON_51_EVENTS),
        7,
        p.castaway_id as CastawayId,
      ).total;
      expect([p.castaway_id, total]).toEqual([
        p.castaway_id,
        expected[p.castaway_id] ?? 0,
      ]);
    }
  });
});

/**
 * Episode 8 from doehm/survivoR@c729c775 ("Update to US51E08"), a pairs
 * episode: one Tribal Council voted out a pair, and survivoR records each vote
 * once per pair member. The journey row is corrected in the importer
 * (JOURNEY_ROW_CORRECTIONS): survivoR names "Christian" with no castaway_id
 * and lost_vote true, but it was Cristian, who won his vote back.
 */
describe("season 51 episode 8", () => {
  const PAIR_VOTERS = [
    "US0754",
    "US0756",
    "US0758",
    "US0760",
    "US0761",
    "US0762",
    "US0765",
    "US0767",
    "US0768",
    "US0772",
  ];

  it("is the eighth episode, post-merge and not a finale", () => {
    expect(SEASON_51_EPISODES[7]).toMatchObject({
      id: "episode_8",
      order: 8,
      name: "Load the Ark, Two by Two",
      air_date: "2026-11-11",
      finale: false,
      merge_occurs: false,
      post_merge: true,
    });
  });

  it("credits the pair's immunity, the double boot and the votes", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 8).map((c) => [
        c.variant,
        [...c.winning_castaways].sort(),
      ]),
    ).toEqual([
      ["team_immunity", ["US0765", "US0772"]],
      ["team_reward", ["US0765", "US0772"]],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 8).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([
      ["US0764", 10, "tribal"],
      ["US0760", 11, "tribal"],
    ]);
    const votes = inEpisode(SEASON_51_VOTE_HISTORY, 8);
    expect([...new Set(votes.map((v) => v.voter_castaway_id))].sort()).toEqual(
      PAIR_VOTERS,
    );
    const against = (id: string, nullified: boolean) =>
      votes.filter(
        (v) => v.target_castaway_id === id && v.nullified === nullified,
      ).length;
    // Jelly's idol cancelled the 8 votes for her pair (Jelly and Devin);
    // Cristian's Shot in the Dark cancelled the one for his (Cristian, Carter).
    expect([against("US0756", true), against("US0761", true)]).toEqual([8, 8]);
    expect([against("US0759", true), against("US0758", true)]).toEqual([1, 1]);
    expect([against("US0764", false), against("US0760", false)]).toEqual([
      1, 1,
    ]);
  });

  it("records each advantage, journey and Shot in the Dark once", () => {
    expect(
      inEpisode(SEASON_51_EVENTS, 8)
        .map((e) => `${e.castaway_id}:${e.action}:${e.multiplier}`)
        .sort(),
    ).toEqual(
      [
        "US0756:use_idol:null",
        "US0756:votes_negated_by_idol:8",
        "US0759:find_extra_vote:null",
        "US0759:go_on_journey:null",
        "US0759:use_shot_in_the_dark_successfully:null",
        "US0762:win_other_advantage:null",
        "US0764:use_shot_in_the_dark_unsuccessfully:null",
      ].sort(),
    );
  });

  it("scores the episode under the existing rules", () => {
    const points = (action: string) =>
      BASE_PLAYER_SCORING.find((r) => r.action === action)!.fixed_value!;
    const pair = points("team_immunity") + points("team_reward");
    const expected: Record<string, number> = {
      US0756: points("use_idol") + 8 * points("votes_negated_by_idol"),
      US0759:
        points("find_extra_vote") +
        points("go_on_journey") +
        points("use_shot_in_the_dark_successfully"),
      US0762: points("win_other_advantage"),
      US0764: 8 + points("use_shot_in_the_dark_unsuccessfully"),
      US0760: 8.5, // second of two boots in episode 8
      US0765: pair,
      US0772: pair,
    };
    expect(expected.US0759).toBe(7.5);
    for (const p of SEASON_51_PLAYERS) {
      const total = getEnhancedSurvivorPoints(
        Object.values(SEASON_51_CHALLENGES),
        Object.values(SEASON_51_ELIMINATIONS),
        Object.values(SEASON_51_EVENTS),
        8,
        p.castaway_id as CastawayId,
      ).total;
      expect([p.castaway_id, total]).toEqual([
        p.castaway_id,
        expected[p.castaway_id] ?? 0,
      ]);
    }
  });
});

const seasonPoints = (episode: number) =>
  Object.fromEntries(
    SEASON_51_PLAYERS.map((p) => [
      p.castaway_id,
      getEnhancedSurvivorPoints(
        Object.values(SEASON_51_CHALLENGES),
        Object.values(SEASON_51_ELIMINATIONS),
        Object.values(SEASON_51_EVENTS),
        episode,
        p.castaway_id as CastawayId,
      ).total,
    ]),
  );
const nonZero = (scores: Record<string, number>) =>
  Object.fromEntries(Object.entries(scores).filter(([, v]) => v !== 0));

/**
 * Episodes 9 and 10 from doehm/survivoR@04d4a558 ("US51E10"). Episode 9 ended
 * in a coin flip, not a vote: Lewis "Lost coin flip", and survivoR's vote rows
 * for it carry no vote, so none is recorded. Episode 10 had two boots.
 */
describe("season 51 episode 9", () => {
  it("is the ninth episode, post-merge and not a finale", () => {
    expect(SEASON_51_EPISODES[8]).toMatchObject({
      id: "episode_9",
      order: 9,
      name: "Wilder Than a Cat in a Bathtub",
      air_date: "2026-11-18",
      finale: false,
      merge_occurs: false,
      post_merge: true,
    });
  });

  it("credits the team reward, Carter's immunity and the coin flip boot", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 9).map((c) => [
        c.variant,
        [...c.winning_castaways].sort(),
      ]),
    ).toEqual([
      ["team_reward", ["US0754", "US0761", "US0762", "US0765", "US0768"]],
      ["immunity", ["US0758"]],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 9).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([["US0765", 12, "tribal"]]);
    expect(inEpisode(SEASON_51_EVENTS, 9)).toEqual([]);
    expect(inEpisode(SEASON_51_VOTE_HISTORY, 9)).toEqual([]);
  });

  it("scores the episode under the existing rules", () => {
    expect(nonZero(seasonPoints(9))).toEqual({
      US0754: 1,
      US0758: 3,
      US0761: 1,
      US0762: 1,
      US0765: 10, // team reward plus 9 for leaving in episode 9
      US0768: 1,
    });
  });
});

describe("season 51 episode 10", () => {
  it("is the tenth episode, post-merge and not a finale", () => {
    expect(SEASON_51_EPISODES[9]).toMatchObject({
      id: "episode_10",
      order: 10,
      name: "Sorting Hogs",
      air_date: "2026-11-25",
      finale: false,
      merge_occurs: false,
      post_merge: true,
    });
  });

  it("credits both immunity wins, Mike's reward, the two boots and the votes", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 10).map((c) => [
        c.variant,
        [...c.winning_castaways].sort(),
      ]),
    ).toEqual([
      ["immunity", ["US0768"]],
      ["reward", ["US0768"]],
      ["immunity", ["US0759"]],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 10).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([
      ["US0767", 13, "tribal"],
      ["US0758", 14, "tribal"],
    ]);
    expect(
      inEpisode(SEASON_51_EVENTS, 10).map(
        (e) => `${e.castaway_id}:${e.action}`,
      ),
      // survivoR 644e522: Carter gave his idol to Cristian before the vote.
    ).toEqual(["US0759:win_idol"]);
    const votes = inEpisode(SEASON_51_VOTE_HISTORY, 10);
    const against = (id: string) =>
      votes.filter((v) => v.target_castaway_id === id).length;
    expect(votes).toHaveLength(17);
    expect([against("US0767"), against("US0758")]).toEqual([7, 5]);
  });

  it("scores the episode under the existing rules", () => {
    expect(nonZero(seasonPoints(10))).toEqual({
      US0758: 10.5, // second boot; he gave his idol away first
      US0759: 4, // immunity 3, idol received 1
      US0767: 10,
      US0768: 5,
    });
  });
});

/**
 * Episodes 11 and 12 from doehm/survivoR@644e522 ("US51E12"). In Episode 11
 * Sharonda won Safety without Choice on a journey and played it for Devin,
 * who left Tribal safe and without a vote.
 */
const votesAgainst = (episode: number) => {
  const counts: Record<string, number> = {};
  for (const v of inEpisode(SEASON_51_VOTE_HISTORY, episode)) {
    counts[v.target_castaway_id] = (counts[v.target_castaway_id] ?? 0) + 1;
  }
  return counts;
};

describe("season 51 episode 11", () => {
  it("is the eleventh episode, post-merge and not a finale", () => {
    expect(SEASON_51_EPISODES[10]).toMatchObject({
      id: "episode_11",
      order: 11,
      name: "My Fangs Feel a Little Sharp Today",
      air_date: "2026-12-02",
      finale: false,
      merge_occurs: false,
      post_merge: true,
    });
  });

  it("credits Sharonda's wins and advantage, and Cristian's boot with the idol", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 11).map((c) => [
        c.variant,
        c.winning_castaways,
      ]),
    ).toEqual([
      ["immunity", ["US0772"]],
      ["reward", ["US0772"]],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 11).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([["US0759", 15, "tribal"]]);
    expect(
      inEpisode(SEASON_51_EVENTS, 11).map(
        (e) => `${e.castaway_id}:${e.action}`,
      ),
    ).toEqual([
      "US0759:voted_out_with_idol",
      "US0756:win_other_advantage",
      "US0756:use_extra_vote",
      "US0772:find_other_advantage",
      "US0772:use_other_advantage",
      "US0772:go_on_journey",
      "US0772:journey_risked_vote",
      "US0772:journey_won_game",
      "US0772:win_other_advantage",
      "US0762:use_shot_in_the_dark_unsuccessfully",
    ]);
    // Devin was sent out and Eric played a Shot in the Dark; Jelly voted twice.
    expect(votesAgainst(11)).toEqual({ US0759: 4, US0754: 2 });
  });

  it("scores the episode under the existing rules", () => {
    expect(nonZero(seasonPoints(11))).toEqual({
      US0756: 4, // Extra Vote received 2, played 2
      US0759: 10, // boot 11, left holding an idol -1
      US0762: 1, // Shot in the Dark
      US0772: 14.5, // immunity 3, reward 2, advantage 7, journey 2.5
    });
  });
});

describe("season 51 episode 12", () => {
  it("is the twelfth episode, post-merge and not a finale", () => {
    expect(SEASON_51_EPISODES[11]).toMatchObject({
      id: "episode_12",
      order: 12,
      name: "My Time Is Up",
      air_date: "2026-12-09",
      finale: false,
      merge_occurs: false,
      post_merge: true,
    });
  });

  it("credits Jelly's reward, Mike's immunity and Thien An's boot", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 12).map((c) => [
        c.variant,
        c.winning_castaways,
      ]),
    ).toEqual([
      ["reward", ["US0756"]],
      ["immunity", ["US0768"]],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 12).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([["US0754", 16, "tribal"]]);
    expect(inEpisode(SEASON_51_EVENTS, 12)).toEqual([]);
    expect(votesAgainst(12)).toEqual({ US0754: 4, US0762: 2 });
  });

  it("scores the episode under the existing rules", () => {
    expect(nonZero(seasonPoints(12))).toEqual({
      US0754: 12,
      US0756: 2,
      US0768: 3,
    });
  });
});

/**
 * Episode 13, the finale, from doehm/survivoR@72a40c2 ("US51 minor updates").
 * Mike was voted out, Devin beat Jelly at fire, and Sharonda won 9-0-0.
 * That commit put Eric third and Devin second, the reverse of 72afda2.
 */
describe("season 51 episode 13", () => {
  it("is the thirteenth and last episode, and the only finale", () => {
    expect(SEASON_51_EPISODES).toHaveLength(13);
    expect(SEASON_51_EPISODES[12]).toMatchObject({
      id: "episode_13",
      order: 13,
      name: "Heavy Is the Head That Wears the Crown",
      air_date: "2026-12-16",
      finale: true,
      merge_occurs: false,
      post_merge: true,
    });
    expect(SEASON_51_EPISODES.filter((e) => e.finale)).toHaveLength(1);
  });

  it("credits both challenges, the boots, the fire and the winner", () => {
    expect(
      inEpisode(SEASON_51_CHALLENGES, 13).map((c) => [
        c.variant,
        c.winning_castaways,
      ]),
    ).toEqual([
      ["immunity", ["US0772"]],
      ["reward", ["US0772"]],
      ["immunity", ["US0762"]],
    ]);
    expect(
      inEpisode(SEASON_51_ELIMINATIONS, 13).map((e) => [
        e.castaway_id,
        e.order,
        e.variant,
      ]),
    ).toEqual([
      ["US0768", 17, "tribal"],
      ["US0756", 18, "tribal"],
      ["US0762", 19, "final_tribal_council"],
      ["US0761", 20, "final_tribal_council"],
    ]);
    expect(
      inEpisode(SEASON_51_EVENTS, 13).map(
        (e) => `${e.castaway_id}:${e.action}`,
      ),
    ).toEqual([
      "US0761:win_fire_making",
      "US0772:win_survivor",
      "US0762:make_final_tribal_council",
      "US0761:make_final_tribal_council",
      "US0772:make_final_tribal_council",
    ]);
    // Only the vote at five; the fire and the jury are not castaway votes.
    expect(votesAgainst(13)).toEqual({ US0768: 4, US0762: 1 });
  });

  it("scores the episode under the existing rules", () => {
    expect(nonZero(seasonPoints(13))).toEqual({
      US0756: 13.5, // second boot of the finale
      US0761: 23.5, // boot 14.5, fire 5, final Tribal 4
      US0762: 21, // immunity 3, boot 14, final Tribal 4
      US0768: 13,
      US0772: 29, // immunity 3, reward 2, final Tribal 4, winner 20
    });
  });

  it("holds nothing from an episode survivoR has not published", () => {
    for (const records of [
      SEASON_51_CHALLENGES,
      SEASON_51_ELIMINATIONS,
      SEASON_51_EVENTS,
      SEASON_51_VOTE_HISTORY,
    ]) {
      for (const r of Object.values(records)) {
        expect(r.episode_num).toBeLessThanOrEqual(13);
      }
    }
  });
});
