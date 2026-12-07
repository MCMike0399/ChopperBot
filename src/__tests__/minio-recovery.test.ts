import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

function recover(scenario: string) {
   const dir = mkdtempSync(join(tmpdir(), "minio-recovery-"));
   try {
      const tool = (name: string, body: string) =>
         writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`, {
            mode: 0o700,
         });
      tool("curl", '[ "$CASE" = healthy ] || [ -f "$FIXTURE/attached" ]');
      tool(
         "ip",
         `if [ "$CASE" = early ]; then exit 1; fi
          echo '2: tailscale0 inet 100.64.0.1/32 scope global tailscale0'`,
      );
      tool(
         "docker",
         `case "$1:$*" in
             inspect:*HostConfig.NetworkMode*) echo minio_default ;;
             inspect:*HostConfig.PortBindings*) echo 100.64.0.1 ;;
             inspect:*State.Status*)
                if [ "$CASE" = detached ]; then echo running; else echo exited; fi ;;
             inspect:*NetworkSettings.Networks*) : ;;
             start:*) echo "start $2" >> "$FIXTURE/actions" ;;
             network:*) echo "$*" >> "$FIXTURE/actions"; touch "$FIXTURE/attached" ;;
             *) exit 99 ;;
          esac`,
      );
      writeFileSync(join(dir, "actions"), "");
      const { status, stderr } = spawnSync(
         "/bin/sh",
         [
            "deploy/recover-minio.sh",
            "minio",
            "minio_default",
            "http://127.0.0.1:9500/minio/health/live",
         ],
         {
            encoding: "utf8",
            env: {
               ...process.env,
               PATH: `${dir}:${process.env.PATH}`,
               CASE: scenario,
               FIXTURE: dir,
            },
         },
      );
      return {
         status,
         stderr,
         actions: readFileSync(join(dir, "actions"), "utf8").trim(),
      };
   } finally {
      rmSync(dir, { recursive: true, force: true });
   }
}

it("leaves healthy MinIO alone", () => {
   expect(recover("healthy")).toEqual({ status: 0, stderr: "", actions: "" });
});

it("defers Docker start until the configured console address is present", () => {
   const { status, stderr, actions } = recover("early");
   expect(status).toBe(1);
   expect(stderr).toContain("waiting for the configured console address");
   expect(actions).toBe("");
});

it("starts an exited container and repairs its missing network endpoint", () => {
   const { status, actions } = recover("exited");
   expect(status).toBe(0);
   expect(actions).toBe(
      "start minio\nnetwork connect --alias minio minio_default minio",
   );
});

it("reattaches a running container without restarting it", () => {
   const { status, actions } = recover("detached");
   expect(status).toBe(0);
   expect(actions).toBe("network connect --alias minio minio_default minio");
});
