import time
import asyncio
import unittest
from copy import deepcopy
from unittest.mock import MagicMock
from unittest.mock import patch
from fastapi.testclient import TestClient
from . import main as game

class SessionFeatures(unittest.TestCase):
    def setUp(self):
        self.save = patch.object(game, 'save_rooms').start()
        self.stats = patch.object(game.accounts, 'increment').start()
        patch.object(game.accounts, 'verify', side_effect=lambda token: token).start()
        self.client = TestClient(game.app)
        self.host = {'playerId': 'host', 'seatKey': 'h'*32, 'name': 'Host'}
        self.guest = {'playerId': 'guest', 'seatKey': 'g'*32, 'name': 'Guest'}
        self.code = self.client.post('/api/rooms', json=self.host, headers={'Authorization': 'Bearer account-a'}).json()['room']['code']
        self.client.post(f'/api/rooms/{self.code}/join', json=self.guest)
        self.room = game.rooms[self.code]
    def tearDown(self):
        patch.stopall()
        game.rooms.pop(self.code, None)
    def test_account_recovers_same_seat_across_devices(self):
        response = self.client.post(f'/api/rooms/{self.code}/join', json={**self.host, 'playerId':'new-device','seatKey':'x'*32}, headers={'Authorization':'Bearer account-a'})
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()['selfId'],'host')
        self.assertEqual(len(response.json()['room']['players']),2)
        denied=self.client.post(f'/api/rooms/{self.code}/join',json=self.host)
        self.assertEqual(denied.status_code,403)
        self.assertNotIn('_seatAccounts',response.json()['room'])
    def test_lobby_names_colors_and_host_settings(self):
        game.execute(self.room,'host',{'action':'rename','name':'Race Fan'})
        self.assertEqual(self.room['players'][0]['name'],'Race Fan')
        game.execute(self.room,'host',{'action':'choose_color','color':game.PAWN_COLORS[4]})
        with self.assertRaises(ValueError):game.execute(self.room,'guest',{'action':'choose_color','color':game.PAWN_COLORS[4]})
        with self.assertRaises(ValueError):game.execute(self.room,'guest',{'action':'settings','startingCash':2500,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'settings','startingCash':2500,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'start'})
        self.assertEqual([p['cash'] for p in self.room['players']],[2500,2500])
        self.assertAlmostEqual(self.room['turnDeadline']-time.time(),30,delta=2)
        with self.assertRaises(ValueError):game.execute(self.room,'host',{'action':'rename','name':'Midgame'})
    def test_landing_is_hidden_until_pawn_arrives(self):
        game.execute(self.room,'host',{'action':'start'})
        with patch.object(game.random,'randint',side_effect=[1,2]):game.execute(self.room,'host',{'action':'roll'})
        public=game.public_room(self.room,'host')
        self.assertEqual(public['phase'],'moving')
        self.assertNotIn('Starbucks',public['lastAction'])
        self.assertNotIn('Starbucks',' '.join(public['log']))
        self.assertIsNone(public['pendingSpace'])
        self.assertEqual(public['lastEvent']['path'],[1,2,3])
        with self.assertRaises(ValueError):game.execute(self.room,'host',{'action':'buy'})
        self.room['_revealAt']=time.time()-1
        self.assertEqual(game.public_room(self.room,'host')['phase'],'buy')
        game.execute(self.room,'host',{'action':'buy'})
        self.assertEqual(self.room['owned']['3'],'host')
        self.assertTrue(any(call.kwargs.get('propertiesBought')==1 for call in self.stats.call_args_list))
    def test_private_and_shared_trade_details(self):
        game.execute(self.room,'host',{'action':'start'})
        self.room['owned']={'1':'host','6':'guest'}
        self.room['players'][0]['properties']=[1]
        self.room['players'][1]['properties']=[6]
        self.room['currentPlayerId']='guest'
        offer={'action':'propose_trade','targetId':'guest','offerCash':75,'requestCash':0,'offerProperties':[1,1],'requestProperties':[6],'shared':False}
        game.execute(self.room,'host',offer)
        self.assertEqual(game.public_room(self.room,'host')['pendingTrade']['offerProperties'],[1])
        self.assertTrue(game.public_room(self.room,'spectator')['pendingTrade']['private'])
        self.assertNotIn('offerCash',game.public_room(self.room,'spectator')['pendingTrade'])
        game.execute(self.room,'guest',{'action':'accept_trade'})
        self.assertEqual(self.room['owned'],{'1':'guest','6':'host'})
        self.assertEqual([p['cash'] for p in self.room['players']],[1425,1575])
        self.assertTrue(game.public_room(self.room,'spectator')['deals'][0]['private'])
        with self.assertRaises(ValueError):game.execute(self.room,'guest',{'action':'accept_trade'})
    def test_disconnect_is_per_player_and_same_account_can_reconnect(self):
        with self.client.websocket_connect(f'/ws/{self.code}') as host:
            host.send_json({'type':'authenticate','playerId':'host','idToken':'account-a'})
            self.assertTrue(host.receive_json()['room']['players'][0]['connected'])
            with self.client.websocket_connect(f'/ws/{self.code}') as guest:
                guest.send_json({'type':'authenticate','playerId':'guest','seatKey':'g'*32})
                guest.receive_json()
                host.receive_json()
            packet=host.receive_json()['room']
            self.assertTrue(packet['players'][0]['connected'])
            self.assertFalse(packet['players'][1]['connected'])
        self.assertFalse(self.room['players'][0]['connected'])
    def test_winner_stat_is_not_duplicated(self):
        self.room['players'][1]['bankrupt']=True
        game.finish_if_one_left(self.room)
        game.finish_if_one_left(self.room)
        wins=[c for c in self.stats.call_args_list if c.kwargs.get('wins')]
        self.assertEqual(len(wins),1)
    def test_deed_rents_follow_each_property_and_development(self):
        self.assertEqual(game.deed_details(self.room,3)['rents'],[4,20,60,180,320,450])
        self.assertEqual(game.deed_details(self.room,37)['rents'][0],35)
        self.room['owned']={'1':'host','3':'host'}
        self.assertEqual(game.deed_details(self.room,3)['currentRent'],8)
        self.room['buildings']={'1':2,'3':2}
        self.assertEqual(game.deed_details(self.room,3)['currentRent'],60)
        self.assertEqual(game.rent_for(self.room,3,7),60)
        self.room['buildings']={'1':5,'3':5}
        self.assertEqual(game.deed_details(self.room,3)['currentRent'],450)
        self.room['mortgaged']=[3]
        self.assertEqual(game.deed_details(self.room,3)['currentRent'],0)
        self.assertEqual(game.deed_details(self.room,3)['buildCost'],50)
        self.assertEqual(game.deed_details(self.room,3)['mortgageValue'],30)
    def test_transport_and_utility_cards_match_rent_engine(self):
        self.room['owned']={'5':'host','15':'host','25':'host','12':'guest','28':'guest'}
        self.assertEqual(game.deed_details(self.room,5)['currentRent'],100)
        self.assertEqual(game.rent_for(self.room,5,7),100)
        self.assertEqual(game.deed_details(self.room,12)['rentMultiplier'],10)
        self.assertEqual(game.rent_for(self.room,12,7),70)
        self.room['mortgaged']=[12]
        self.assertEqual(game.deed_details(self.room,12)['rentMultiplier'],0)
        self.assertEqual(game.rent_for(self.room,12,7),0)
    def test_expired_turn_is_advanced_by_server(self):
        game.execute(self.room,'host',{'action':'settings','startingCash':1500,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'start'})
        self.room['players'][0]['connected']=True
        self.room['phase']='end'
        self.room['turnDeadline']=time.time()-2
        async def run_clock():
            task=asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.2)
            task.cancel()
            try:await task
            except asyncio.CancelledError:pass
        asyncio.run(run_clock())
        self.assertEqual(self.room['currentPlayerId'],'guest')
        self.assertEqual(self.room['phase'],'roll')
    def test_empty_table_pauses_instead_of_playing_without_people(self):
        game.execute(self.room,'host',{'action':'settings','startingCash':1500,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'start'})
        self.room['turnDeadline']=time.time()-2
        async def run_clock():
            task=asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.2)
            task.cancel()
            try:await task
            except asyncio.CancelledError:pass
        asyncio.run(run_clock())
        self.assertEqual(self.room['phase'],'roll')
        self.assertIsNone(self.room['dice'])
        self.assertIn('_clockPausedAt',self.room)

    def prepare_purchase(self, position=3):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['players'][0]['position'] = position
        self.room['pendingSpace'] = position
        self.room['phase'] = 'buy'

    def test_auction_floor_rounds_and_ten_dollar_steps(self):
        self.prepare_purchase()
        game.execute(self.room, 'host', {'action': 'decline'})
        public = game.public_room(self.room, 'guest')
        self.assertEqual(public['auction']['minimumBid'], 60)
        self.assertIn('Opening bid $60', public['lastAction'])
        for amount in (50, 65):
            with self.assertRaises(ValueError):
                game.execute(self.room, 'host', {'action': 'bid', 'amount': amount})
        game.execute(self.room, 'host', {'action': 'bid', 'amount': 60})
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertEqual(game.public_room(self.room)['auction']['minimumBid'], 70)
        game.execute(self.room, 'guest', {'action': 'bid', 'amount': 70})
        self.assertEqual(self.room['currentPlayerId'], 'host')
        game.execute(self.room, 'host', {'action': 'bid', 'amount': 80})
        game.execute(self.room, 'guest', {'action': 'pass_bid'})
        self.assertIsNone(self.room['auction'])
        self.assertEqual(self.room['owned']['3'], 'host')
        self.assertEqual(self.room['players'][0]['cash'], 1420)
        self.assertEqual(self.room['players'][1]['cash'], 1500)
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertEqual(self.room['phase'], 'roll')
        self.assertEqual(self.room['turn'], 2)
        purchases = [call for call in self.stats.call_args_list if call.kwargs.get('propertiesBought')]
        self.assertEqual(len(purchases), 1)

    def test_all_pass_keeps_property_unowned_and_advances(self):
        self.prepare_purchase()
        game.execute(self.room, 'host', {'action': 'decline'})
        game.execute(self.room, 'host', {'action': 'pass_bid'})
        game.execute(self.room, 'guest', {'action': 'pass_bid'})
        self.assertEqual(self.room['owned'], {})
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertEqual(self.room['phase'], 'roll')

    def test_purchase_advances_automatically_but_doubles_roll_again(self):
        self.prepare_purchase()
        game.execute(self.room, 'host', {'action': 'buy'})
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertEqual(self.room['phase'], 'roll')
        self.assertEqual(self.room['owned']['3'], 'host')
        self.room['currentPlayerId'] = 'host'
        self.room['pendingSpace'] = 6
        self.room['phase'] = 'buy'
        self.room['extraRoll'] = True
        game.execute(self.room, 'host', {'action': 'buy'})
        self.assertEqual(self.room['currentPlayerId'], 'host')
        self.assertEqual(self.room['phase'], 'roll')
        self.assertFalse(self.room['extraRoll'])

    def test_resolved_landing_advances_only_after_animation(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['players'][0]['connected'] = True
        with patch.object(game.random, 'randint', side_effect=[1, 3]):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertEqual(game.public_room(self.room)['phase'], 'moving')
        self.assertEqual(self.room['currentPlayerId'], 'host')
        self.room['_revealAt'] = time.time() - 1
        async def advance_clock():
            task = asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.1)
            task.cancel()
            try: await task
            except asyncio.CancelledError: pass
        asyncio.run(advance_clock())
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertEqual(self.room['players'][0]['cash'], 1300)
        self.assertEqual(self.room['phase'], 'roll')

    def test_handoff_reloads_latest_saved_game_without_resetting_it(self):
        self.prepare_purchase()
        self.room['owned'] = {'1': 'host'}
        self.room['buildings'] = {'1': 2}
        self.room['players'][0]['cash'] = 1234
        self.room['players'][0]['properties'] = [1]
        saved = deepcopy(self.room)
        control = MagicMock()
        control.collection.return_value.document.return_value.get.return_value.to_dict.return_value = {'released': True, 'pausedAt': time.time()}
        with patch.object(game, 'handoff_id', 'test-handoff'), patch.object(game, 'deployment_ready', False), patch.object(game, 'db', control), patch.object(game, 'rooms', {}), patch.object(game, 'load_rooms', return_value={self.code: saved}):
            self.assertEqual(self.client.get(f'/api/rooms/{self.code}').status_code, 503)
            asyncio.run(game.deployment_handoff())
            resumed = game.rooms[self.code]
            self.assertTrue(game.deployment_ready)
            for key in ('players', 'board', 'phase', 'turn', 'currentPlayerId', 'owned', 'buildings', '_seatKeys', '_accounts', 'pendingSpace'):
                self.assertEqual(resumed[key], self.room[key])

if __name__=='__main__':unittest.main()
