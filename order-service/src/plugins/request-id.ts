import { type FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { generateRequestId } from "shared";

const requestIdPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    const requestId =
      (request.headers["x-request-id"] as string) || generateRequestId();
    request.requestId = requestId;
    request.log = request.log.child({ requestId });
    void reply.header("x-request-id", requestId);
  });
};

export default fp(requestIdPlugin, { name: "request-id" });

declare module "fastify" {
  interface FastifyRequest {
    requestId: string;
  }
}
