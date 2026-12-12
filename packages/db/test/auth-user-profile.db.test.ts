import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { connect } from "./database.js";

const sql = connect();
afterAll(() => sql.end());

type Profile = {
  github_login: string | null;
  display_name: string | null;
  avatar_url: string | null;
};

async function profileOf(id: string): Promise<Profile | undefined> {
  const [row] = await sql<Profile[]>`
    select github_login, display_name, avatar_url from public.users where id = ${id}
  `;
  return row;
}

describe("users profile created on first sign-in", () => {
  it("copies the GitHub metadata of the new auth user", async () => {
    const id = randomUUID();
    await sql`
      insert into auth.users (id, email, raw_user_meta_data)
      values (${id}, 'octocat@example.com', ${sql.json({
        user_name: "octocat",
        full_name: "The Octocat",
        avatar_url: "https://avatars.example.com/octocat.png",
      })})
    `;

    expect(await profileOf(id)).toEqual({
      github_login: "octocat",
      display_name: "The Octocat",
      avatar_url: "https://avatars.example.com/octocat.png",
    });
  });

  it("creates an empty profile when the provider sent no metadata", async () => {
    const id = randomUUID();
    await sql`insert into auth.users (id, email) values (${id}, 'nometa@example.com')`;

    expect(await profileOf(id)).toEqual({
      github_login: null,
      display_name: null,
      avatar_url: null,
    });
  });

  it("cannot be called directly by the API roles", async () => {
    const [row] = await sql<{ allowed: boolean }[]>`
      select has_function_privilege('authenticated', 'public.handle_new_auth_user()', 'execute') as allowed
    `;
    expect(row?.allowed).toBe(false);
  });
});
