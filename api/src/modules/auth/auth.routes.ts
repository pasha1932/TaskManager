import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import {
  createSession,
  getUserById,
  login,
  logout,
  refresh,
  register,
} from "./auth.service.js";
import {
  type LoginInput,
  loginSchema,
  type RegisterInput,
  registerSchema,
} from "./auth.schemas.js";
import {
  clearRefreshCookie,
  getRefreshCookie,
  setRefreshCookie,
} from "./tokens.js";
import { requireAuth } from "../../middlewares/require-auth.js";
import { AppError } from "../../shared/errors.js";
import { createAuthLimiter } from "../../middlewares/rate-limit.js";

export function createAuthRouter() {
  const router = Router();
const registerLimiter = createAuthLimiter('register');
const loginLimiter = createAuthLimiter('login');

  router.post(
    "/register",
    registerLimiter,
    validate({ body: registerSchema }),
    async (req, res) => {
      const user = await register(req.body as RegisterInput);
      const { accessToken, refreshToken } = await createSession(user.id);
      setRefreshCookie(res, refreshToken);
      res.status(201).json({ user, accessToken });
    },
  );

  router.post(
    "/login",
    loginLimiter,
    validate({ body: loginSchema }),
    async (req, res) => {
      const user = await login(req.body as LoginInput);
      const { accessToken, refreshToken } = await createSession(user.id);
      setRefreshCookie(res, refreshToken);
      res.status(200).json({ user, accessToken });
    },
  );

  router.get("/me", requireAuth, async (_req, res) => {
    const user = await getUserById(res.locals.userId);
    res.json({ user });
  });

  router.post("/refresh", async (req, res) => {
    const rawToken = getRefreshCookie(req);

    try {
      const { accessToken, refreshToken } = await refresh(rawToken);
      setRefreshCookie(res, refreshToken);
      res.json({ accessToken });
    } catch (err) {
      if (err instanceof AppError) {
        clearRefreshCookie(res);
      }
      throw err;
    }
  });

  router.post("/logout", async (req, res) => {
    await logout(getRefreshCookie(req));
    clearRefreshCookie(res);
    res.status(204).end();
  });

  return router;
}
