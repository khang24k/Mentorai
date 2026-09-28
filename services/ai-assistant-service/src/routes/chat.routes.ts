import { Router } from 'express';
import Joi from 'joi';
import { authenticate } from '../middlewares/auth.middleware';
import * as chatController from '../controllers/chat.controller';
import { NextFunction, Request, Response } from 'express';

import { isDatabaseConnected } from '../config/database';

const router = Router();

const validateBody = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error } = schema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: error.details[0].message }
      });
    }
    next();
  };
};

const sendMessageSchema = Joi.object({
  message: Joi.string().max(1000).required(),
  conversationId: Joi.string().optional()
});

const createConversationSchema = Joi.object({
  title: Joi.string().max(100).optional(),
  contextType: Joi.string().valid('general', 'subject', 'task').optional(),
  contextId: Joi.number().optional()
});

const updateTitleSchema = Joi.object({
  title: Joi.string().max(100).required()
});

router.use(authenticate);

router.get('/conversations', chatController.listConversations);
router.post('/conversations', validateBody(createConversationSchema), chatController.createConversation);
router.get('/conversations/:id', chatController.getConversation);
router.delete('/conversations/:id', chatController.deleteConversation);
router.patch('/conversations/:id/title', validateBody(updateTitleSchema), chatController.updateTitle);
router.post('/chat', validateBody(sendMessageSchema), chatController.sendMessage);

export default router;
